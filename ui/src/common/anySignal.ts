export function anySignal(...signals: (AbortSignal | undefined)[]): AbortSignal {
  const abort = new AbortController();
  for (const signal of signals) {
    if (signal?.aborted) abort.abort();
    else signal?.addEventListener('abort', () => abort.abort(), { once: true, signal: abort.signal });
  }
  return abort.signal;
}
