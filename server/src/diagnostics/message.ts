import type { DiagnosticMessage, Translatable } from './types.js';

export function msg(key: DiagnosticMessage, params?: Record<string, string | number>): Translatable {
  return { key, params };
}
