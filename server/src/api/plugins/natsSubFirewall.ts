import { CALLER_ACCESS_HEADER, CALLER_CONN_HEADER, CALLER_ROLE_HEADER, CALLER_USER_HEADER } from '@camera.ui/rpc';

const CRLF = Buffer.from('\r\n');
const MAX_CONTROL_LINE = 16384;
const MAX_HEADERS = 65536;
const HEADER_VERSION = 'NATS/1.0';
const VIEWER_FIELD = `${CALLER_ROLE_HEADER}: viewer`;
const STAMPED_NAMES = [CALLER_ROLE_HEADER, CALLER_CONN_HEADER, CALLER_USER_HEADER, CALLER_ACCESS_HEADER].map((name) => name.toLowerCase());
const HEADER_FIELD = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+:[ -~]*$/;

interface PendingHeaders {
  target: string;
  headerSize: number;
  totalSize: number;
}

export interface NatsSubFirewallHooks {
  forward: (chunk: Buffer) => void;
  close: (reason: string) => void;
  publishedAs: (subject: string) => string | undefined;
  subscribedAs: (subject: string) => string | undefined;
  unsubscribed: (subject: string) => void;
  refused: (subject: string, reply?: string) => void;
  rewriteConnect?: (connect: Record<string, unknown>) => Record<string, unknown>;
}

export class NatsSubFirewall {
  private static readonly RESTRICTED_ROOTS = ['rpc', '_rpc', '_INBOX', 'notifications'];
  private static readonly SESSION_ROOTS = ['rpc.cb.', '_rpc.cb.', '_rpc.iterator.'];

  private buffer: Buffer = Buffer.alloc(0);
  private payloadRemaining = 0;
  private refusedRemaining = 0;
  private pendingHeaders?: PendingHeaders;
  private closed = false;
  private recheckDue = false;
  private stamp: string[] = [];
  private stampedHeaders: Buffer = headerBlock([], []);
  private readonly allowedPrefixes: string[];
  private readonly replyPrefixes: string[];
  private readonly subscriptions = new Map<string, string>();

  constructor(
    private readonly connId: string,
    private readonly userId: string,
    accessId: string,
    private readonly hooks: NatsSubFirewallHooks,
    readsInbox = true,
  ) {
    this.replyPrefixes = [`rpc.reply.${connId}`, `_INBOX.${connId}`];
    this.allowedPrefixes = [
      ...this.replyPrefixes,
      `rpc.cb.${connId}`,
      `_rpc.cb.${connId}`,
      `_rpc.iterator.${connId}`,
      ...(readsInbox ? [`notifications.user.${userId}`] : []),
    ];
    this.stampAccess(accessId);
  }

  public push(chunk: Buffer): void {
    if (this.closed) {
      return;
    }

    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    this.drain();
  }

  public stampAccess(accessId: string): void {
    this.stamp = [VIEWER_FIELD, `${CALLER_CONN_HEADER}: ${this.connId}`, `${CALLER_USER_HEADER}: ${this.userId}`, `${CALLER_ACCESS_HEADER}: ${accessId}`];
    this.stampedHeaders = headerBlock([], this.stamp);
  }

  public recheckSubscriptions(): void {
    this.recheckDue = true;
    this.dropSubscriptions();
  }

  private dropSubscriptions(): void {
    // a line in the middle of a payload would become part of it
    if (!this.recheckDue || this.closed || this.payloadRemaining > 0) return;
    this.recheckDue = false;
    for (const [sid, subject] of this.subscriptions) {
      if (this.hooks.subscribedAs(subject) !== undefined) continue;
      this.forget(sid);
      this.hooks.forward(Buffer.from(`UNSUB ${sid}\r\n`));
    }
  }

  private fail(reason: string): void {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.hooks.close(reason);
  }

  private drain(): void {
    while (!this.closed && this.buffer.length > 0) {
      if (this.pendingHeaders) {
        if (this.buffer.length < this.pendingHeaders.headerSize) return;
        this.forwardHeaders(this.pendingHeaders);
        continue;
      }

      if (this.payloadRemaining > 0) {
        const take = Math.min(this.payloadRemaining, this.buffer.length);
        this.hooks.forward(this.buffer.subarray(0, take));
        this.buffer = this.buffer.subarray(take);
        this.payloadRemaining -= take;
        this.dropSubscriptions();
        continue;
      }

      if (this.refusedRemaining > 0) {
        const take = Math.min(this.refusedRemaining, this.buffer.length);
        this.buffer = this.buffer.subarray(take);
        this.refusedRemaining -= take;
        continue;
      }

      const newlineIndex = this.buffer.indexOf(0x0a);
      if (newlineIndex === -1) {
        if (this.buffer.length > MAX_CONTROL_LINE) {
          this.fail('control line exceeds limit');
        }
        return;
      }

      const lineBuffer = this.buffer.subarray(0, newlineIndex + 1);
      this.buffer = this.buffer.subarray(newlineIndex + 1);
      this.handleCommand(lineBuffer);
    }
  }

  private handleCommand(lineBuffer: Buffer): void {
    const line = lineBuffer.toString('latin1');
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      this.hooks.forward(lineBuffer);
      return;
    }

    const spaceIndex = trimmed.search(/\s/);
    const verb = (spaceIndex === -1 ? trimmed : trimmed.slice(0, spaceIndex)).toUpperCase();
    const rest = spaceIndex === -1 ? '' : trimmed.slice(spaceIndex + 1).trim();

    switch (verb) {
      case 'CONNECT':
        this.handleConnect(rest, lineBuffer);
        return;
      case 'SUB':
        this.handleSub(rest, lineBuffer);
        return;
      case 'PUB':
      case 'HPUB':
        this.handlePub(verb, rest);
        return;
      case 'UNSUB':
        this.handleUnsub(rest, lineBuffer);
        return;
      case 'PING':
      case 'PONG':
        this.hooks.forward(lineBuffer);
        return;
      default:
        // the client protocol has no other verbs
        this.fail(`unexpected NATS verb: ${verb}`);
    }
  }

  private handleConnect(rest: string, lineBuffer: Buffer): void {
    if (!this.hooks.rewriteConnect) {
      this.hooks.forward(lineBuffer);
      return;
    }

    try {
      const parsed = JSON.parse(rest) as Record<string, unknown>;
      // the role header goes on every publish
      const rewritten = { ...this.hooks.rewriteConnect(parsed), headers: true };
      this.hooks.forward(Buffer.from(`CONNECT ${JSON.stringify(rewritten)}\r\n`));
    } catch {
      this.fail('unparseable CONNECT frame');
    }
  }

  private handleSub(rest: string, lineBuffer: Buffer): void {
    // SUB <subject> [queue-group] <sid>
    const [subject = '', ...options] = rest.split(/\s+/);
    if (!this.isSubjectAllowed(subject)) {
      this.fail(`subscribe not permitted: ${subject}`);
      return;
    }
    if (underPrefix(subject, this.allowedPrefixes)) {
      this.hooks.forward(lineBuffer);
      return;
    }

    const target = this.hooks.subscribedAs(subject);
    if (target === undefined) {
      this.hooks.refused(subject);
      return;
    }
    this.subscriptions.set(options.at(-1) ?? '', subject);
    this.hooks.forward(Buffer.from(`SUB ${[target, ...options].join(' ')}\r\n`));
  }

  private handleUnsub(rest: string, lineBuffer: Buffer): void {
    // UNSUB <sid> [max messages]
    const [sid = '', max] = rest.split(/\s+/);
    if (max === undefined) this.forget(sid);
    this.hooks.forward(lineBuffer);
  }

  private forget(sid: string): void {
    const subject = this.subscriptions.get(sid);
    if (subject === undefined) return;
    this.subscriptions.delete(sid);
    if (![...this.subscriptions.values()].includes(subject)) this.hooks.unsubscribed(subject);
  }

  private handlePub(verb: string, rest: string): void {
    // PUB <subject> [reply] <size>, HPUB <subject> [reply] <header size> <total size>
    const tokens = rest.split(/\s+/).filter((token) => token.length > 0);
    const sizes = tokens.splice(verb === 'HPUB' ? -2 : -1).map(Number);
    if (tokens.length < 1 || tokens.length > 2 || sizes.some((size) => !Number.isInteger(size) || size < 0)) {
      this.fail(`malformed ${verb} frame`);
      return;
    }

    const [subject, reply] = tokens;
    const ofSession = NatsSubFirewall.SESSION_ROOTS.some((root) => subject.startsWith(root));
    if (ofSession && !underPrefix(subject, this.allowedPrefixes)) {
      this.fail(`publish not permitted: ${subject}`);
      return;
    }
    if (reply !== undefined && !underPrefix(reply, this.replyPrefixes)) {
      this.fail(`reply subject not permitted: ${reply}`);
      return;
    }

    const goesTo = ofSession ? subject : this.hooks.publishedAs(subject);
    if (goesTo === undefined) {
      this.refusedRemaining = sizes.at(-1)! + CRLF.length;
      this.hooks.refused(subject, reply);
      return;
    }

    const target = reply === undefined ? goesTo : `${goesTo} ${reply}`;
    if (verb === 'PUB') {
      const [size] = sizes;
      this.hooks.forward(Buffer.from(`HPUB ${target} ${this.stampedHeaders.length} ${this.stampedHeaders.length + size}\r\n`));
      this.hooks.forward(this.stampedHeaders);
      this.payloadRemaining = size + CRLF.length;
      return;
    }

    const [headerSize, totalSize] = sizes;
    if (headerSize > MAX_HEADERS || totalSize < headerSize) {
      this.fail('malformed HPUB frame');
      return;
    }

    this.pendingHeaders = { target, headerSize, totalSize };
  }

  private forwardHeaders({ target, headerSize, totalSize }: PendingHeaders): void {
    const headers = viewerHeaders(this.buffer.subarray(0, headerSize), this.stamp);
    this.buffer = this.buffer.subarray(headerSize);
    this.pendingHeaders = undefined;
    if (!headers) {
      this.fail('malformed HPUB headers');
      return;
    }

    this.hooks.forward(Buffer.from(`HPUB ${target} ${headers.length} ${headers.length + totalSize - headerSize}\r\n`));
    this.hooks.forward(headers);
    this.payloadRemaining = totalSize - headerSize + CRLF.length;
  }

  private isSubjectAllowed(subject: string): boolean {
    const firstToken = subject.split('.', 1)[0];
    if (firstToken === '' || firstToken === '*' || firstToken === '>' || firstToken.startsWith('$')) {
      return false;
    }

    // stream.<call>.<connection>.<number>
    if (firstToken === 'stream') {
      return subject.split('.').at(-2) === this.connId;
    }

    if (!NatsSubFirewall.RESTRICTED_ROOTS.includes(firstToken)) {
      return true;
    }

    return underPrefix(subject, this.allowedPrefixes);
  }
}

function underPrefix(subject: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => subject === prefix || subject.startsWith(`${prefix}.`));
}

function viewerHeaders(block: Buffer, stamp: string[]): Buffer | undefined {
  const text = block.toString('latin1');
  if (!text.endsWith('\r\n\r\n')) return undefined;

  const [version, ...fields] = text.slice(0, -4).split('\r\n');
  // a status after the version is the server's to send, a client header block has none
  if (version !== HEADER_VERSION || !fields.every((field) => HEADER_FIELD.test(field))) return undefined;

  const kept = fields.filter((field) => !STAMPED_NAMES.includes(field.slice(0, field.indexOf(':')).trim().toLowerCase()));
  return headerBlock(kept, stamp);
}

function headerBlock(fields: string[], stamp: string[]): Buffer {
  return Buffer.from([HEADER_VERSION, ...fields, ...stamp, '', ''].join('\r\n'), 'latin1');
}
