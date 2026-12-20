import { close, open, read, stat, unlink } from 'node:fs';
import { promisify } from 'node:util';

import { RPCMethod } from '@camera.ui/rpc';

import { NamespaceManager } from '../../../../rpc/namespaces.js';

import type { RPCClient } from '@camera.ui/rpc';
import type { FileServeStat, PluginFileServeInterface } from '../../../../rpc/interfaces/download.js';

const statAsync = promisify(stat);
const openAsync = promisify(open);
const readAsync = promisify(read);
const closeAsync = promisify(close);
const unlinkAsync = promisify(unlink);

const MAX_CHUNK_BYTES = 1024 * 1024;

export class PluginFileServer implements PluginFileServeInterface {
  #closeHandler?: () => Promise<void>;
  #offered = new Set<string>();

  constructor(
    private readonly proxy: RPCClient,
    private readonly pluginId: string,
  ) {}

  public async register(): Promise<void> {
    const subject = NamespaceManager.pluginFileServeRpc(this.pluginId);
    this.#closeHandler = await this.proxy.registerHandler(subject, this);
  }

  public async close(): Promise<void> {
    await this.#closeHandler?.();
    this.#closeHandler = undefined;
  }

  public offer(...paths: (string | undefined)[]): void {
    for (const path of paths) if (path) this.#offered.add(path);
  }

  @RPCMethod
  public async statFile(filePath: string): Promise<FileServeStat> {
    if (!this.#offered.has(filePath)) return { exists: false, size: 0 };
    try {
      const stats = await statAsync(filePath);
      return { exists: stats.isFile(), size: stats.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  @RPCMethod
  public async readFileChunk(filePath: string, offset: number, length: number): Promise<Uint8Array> {
    this.assertOffered(filePath);
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(length) || length < 0 || length > MAX_CHUNK_BYTES) {
      throw new Error('invalid chunk range');
    }
    const fd = await openAsync(filePath, 'r');
    try {
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await readAsync(fd, buffer, 0, length, offset);
      return buffer.subarray(0, bytesRead);
    } finally {
      await closeAsync(fd);
    }
  }

  @RPCMethod
  public async deleteFile(filePath: string): Promise<void> {
    this.assertOffered(filePath);
    this.#offered.delete(filePath);
    await unlinkAsync(filePath).catch(() => {});
  }

  private assertOffered(filePath: string): void {
    if (!this.#offered.has(filePath)) throw new Error('this file was not offered for download');
  }
}
