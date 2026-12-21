import { chmodSync, lstatSync, mkdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FatalBootError } from './ipc.js';

export const TMP_BASE = join(tmpdir(), process.getuid ? `.camera.ui-${process.getuid()}` : '.camera.ui');

export function ensureTmpBase(): string {
  mkdirSync(TMP_BASE, { recursive: true, mode: 0o700 });
  if (process.platform === 'win32') return TMP_BASE;

  const stat = lstatSync(TMP_BASE);
  if (!stat.isDirectory() || stat.uid !== process.getuid!()) {
    throw new FatalBootError(`${TMP_BASE} does not belong to this user. Remove it and start camera.ui again.`);
  }
  if (stat.mode & 0o077) chmodSync(TMP_BASE, 0o700);
  return TMP_BASE;
}

export function dropOthersAccess(path: string): void {
  if (process.platform === 'win32') return;
  const { mode } = statSync(path);
  if (!(mode & 0o077)) return;
  try {
    chmodSync(path, mode & 0o700);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
  }
}
