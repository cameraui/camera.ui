const CRLF_SIZE = 2;
const MAX_CONTROL_LINE = 16384;
const MAX_PAYLOAD = 64 * 1024;
const LATER_PART = /^x-chunk-index:[ \t]*0*[1-9]\d*[ \t]*$/im;
const PART = /^x-chunk-index:/gim;

interface PendingCall {
  subject: string;
  headerSize: number;
  size: number;
  rest: number;
}

export interface NatsCallsHooks {
  watches: (subject: string) => boolean;
  // a big payload only with its beginning
  called: (subject: string, payload: Buffer) => void;
}

export class NatsCalls {
  private buffer: Buffer = Buffer.alloc(0);
  private skipped = 0;
  private pending?: PendingCall;

  constructor(private readonly hooks: NatsCallsHooks) {}

  public push(chunk: Buffer): void {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);

    while (this.buffer.length > 0) {
      if (this.skipped > 0) {
        this.skipped -= this.take(Math.min(this.skipped, this.buffer.length)).length;
      } else if (this.pending) {
        const { subject, headerSize, size, rest } = this.pending;
        if (this.buffer.length < size) return;
        this.pending = undefined;
        this.skipped = rest + CRLF_SIZE;
        const message = this.take(size);
        if (!continues(message.subarray(0, headerSize))) this.hooks.called(subject, message.subarray(headerSize));
      } else {
        const end = this.buffer.indexOf(0x0a);
        if (end === -1) {
          if (this.buffer.length > MAX_CONTROL_LINE) throw new Error('control line exceeds limit');
          return;
        }
        this.readLine(
          this.take(end + 1)
            .toString('latin1')
            .trim(),
        );
      }
    }
  }

  private readLine(line: string): void {
    // PUB <subject> [reply] <size>, HPUB <subject> [reply] <header size> <total size>
    const [verb, subject = '', ...rest] = line.split(/\s+/);
    const withHeaders = verb.toUpperCase() === 'HPUB';
    if (!withHeaders && verb.toUpperCase() !== 'PUB') return;

    const size = Number(rest.at(-1));
    const headerSize = withHeaders ? Number(rest.at(-2)) : 0;
    if (!Number.isInteger(size) || !Number.isInteger(headerSize) || headerSize < 0 || size < headerSize) throw new Error('malformed publish');

    if (!this.hooks.watches(subject)) {
      this.skipped = size + CRLF_SIZE;
      return;
    }
    if (headerSize > MAX_PAYLOAD) throw new Error('malformed publish');
    const read = Math.min(size, headerSize + MAX_PAYLOAD);
    this.pending = { subject, headerSize, size: read, rest: size - read };
  }

  private take(size: number): Buffer {
    const taken = this.buffer.subarray(0, size);
    this.buffer = this.buffer.subarray(size);
    return taken;
  }
}

function continues(headers: Buffer): boolean {
  const text = headers.toString('latin1');
  return LATER_PART.test(text) && text.match(PART)!.length === 1;
}
