import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export function nodeAvVersion(): string {
  try {
    const entry = createRequire(import.meta.url).resolve('node-av');
    return JSON.parse(readFileSync(join(dirname(entry), '..', 'package.json'), 'utf8')).version;
  } catch {
    return '?';
  }
}
