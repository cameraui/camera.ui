import { isIPv4, isIPv6 } from 'node:net';

export class AttemptLimiter {
  private failures = new Map<string, { count: number; first: number }>();

  constructor(
    private windowMs: number,
    private maxFailures: number,
    private maxKeys = 10_000,
  ) {}

  public isLimited(key: string): boolean {
    this.prune(Date.now());
    const entry = this.failures.get(key);
    if (!entry) return this.failures.size >= this.maxKeys;
    return entry.count >= this.maxFailures;
  }

  public recordFailure(key: string): void {
    const now = Date.now();
    this.prune(now);
    const entry = this.failures.get(key);
    if (entry) {
      entry.count++;
      return;
    }
    if (this.failures.size < this.maxKeys) this.failures.set(key, { count: 1, first: now });
  }

  public clear(key: string): void {
    this.failures.delete(key);
  }

  private prune(now: number): void {
    for (const [key, entry] of this.failures) {
      if (now - entry.first <= this.windowMs) return;
      this.failures.delete(key);
    }
  }
}

export function clientNetwork(ip: string, prefixGroups: 3 | 4 = 4): string {
  const mapped = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIPv4(mapped) || !isIPv6(ip)) return mapped;

  const [head, tail] = ip.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const width = (groups: string[]) => groups.reduce((sum, group) => sum + (group.includes('.') ? 2 : 1), 0);
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - width(left) - width(right)).fill('0'), ...right];
  return `${groups
    .slice(0, prefixGroups)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')}::/${prefixGroups * 16}`;
}
