export interface RunTraceEntry {
  nodeId: string;
  nodeType: string;
  status: 'completed' | 'skipped' | 'stopped' | 'error' | 'running';
  handle?: string;
  error?: string;
  startedAt: number;
  durationMs?: number;
}

export interface AutomationRun {
  flowId: string;
  startedAt: number;
  finishedAt?: number;
  status: 'success' | 'restarted' | 'error' | 'running';
  error?: string;
  triggerType: string;
  entries: RunTraceEntry[];
  warnings: string[];
}

const MAX_ENTRIES = 200;
const MAX_WARNINGS = 20;

export class RunTrace {
  public entries: RunTraceEntry[] = [];
  public warnings: string[] = [];

  private running = new Map<string, RunTraceEntry>();

  public get snapshot(): RunTraceEntry[] {
    return [...this.entries, ...this.running.values()];
  }

  public begin(nodeId: string, nodeType: string): void {
    this.running.set(nodeId, { nodeId, nodeType, status: 'running', startedAt: Date.now() });
  }

  public addEntry(entry: RunTraceEntry): void {
    this.running.delete(entry.nodeId);
    if (this.entries.length >= MAX_ENTRIES) return;
    this.entries.push(entry);
  }

  public addWarning(message: string): void {
    if (this.warnings.length >= MAX_WARNINGS || this.warnings.includes(message)) return;
    this.warnings.push(message);
  }
}
