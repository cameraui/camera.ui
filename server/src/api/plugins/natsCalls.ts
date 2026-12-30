const CRLF_SIZE = 2;
const MAX_CONTROL_LINE = 16384;
const MAX_PAYLOAD = 64 * 1024;

interface PendingCall {
  subject: string;
  headerSize: number;
  size: number;
}

export interface NatsCallsHooks {
  watches: (subject: string) => boolean;
  // without a payload when it is too big to look into
  called: (subject: string, payload?: Buffer) => void;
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
        const { subject, headerSize, size } = this.pending;
        if (this.buffer.length < size) return;
        this.pending = undefined;
        this.skipped = CRLF_SIZE;
        this.hooks.called(subject, this.take(size).subarray(headerSize));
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
    } else if (size > MAX_PAYLOAD) {
      this.skipped = size + CRLF_SIZE;
      this.hooks.called(subject);
    } else {
      this.pending = { subject, headerSize, size };
    }
  }

  private take(size: number): Buffer {
    const taken = this.buffer.subarray(0, size);
    this.buffer = this.buffer.subarray(size);
    return taken;
  }
}
