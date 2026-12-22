import { randomBytes } from 'node:crypto';
import { createSocket } from 'node:dgram';

export interface StunTarget {
  host: string;
  port: number;
}

export interface StunMapping {
  address: string;
  port: number;
}

const TIMEOUT_MS = 2_000;
const HEADER_LENGTH = 20;
const MAGIC_COOKIE = 0x2112a442;
const BINDING_REQUEST = 0x0001;
const BINDING_SUCCESS = 0x0101;
const XOR_MAPPED_ADDRESS = 0x0020;
const IPV4 = 0x01;

export function stunMappings(targets: StunTarget[]): Promise<(StunMapping | undefined)[]> {
  return new Promise((resolve) => {
    const socket = createSocket('udp4');
    const ids = targets.map(() => randomBytes(12));
    const results: (StunMapping | undefined)[] = targets.map(() => undefined);
    const open = new Set(targets.keys());

    const finish = (): void => {
      clearTimeout(timer);
      socket.removeAllListeners('message');
      socket.close();
      resolve(results);
    };
    const settle = (index: number, mapping?: StunMapping): void => {
      if (!open.delete(index)) return;
      results[index] = mapping;
      if (!open.size) finish();
    };
    const timer = setTimeout(() => {
      open.clear();
      finish();
    }, TIMEOUT_MS);

    socket.on('error', () => {
      for (const index of [...open]) settle(index);
    });
    socket.on('message', (message: Buffer) => {
      const index = ids.findIndex((id) => message.length >= HEADER_LENGTH && message.subarray(8, HEADER_LENGTH).equals(id));
      if (index >= 0 && message.readUInt16BE(0) === BINDING_SUCCESS) settle(index, readMapping(message) ?? { address: '', port: 0 });
    });

    targets.forEach(({ host, port }, index) => {
      const request = Buffer.alloc(HEADER_LENGTH);
      request.writeUInt16BE(BINDING_REQUEST, 0);
      request.writeUInt32BE(MAGIC_COOKIE, 4);
      ids[index].copy(request, 8);
      socket.send(request, port, host, (error) => {
        if (error) settle(index);
      });
    });
  });
}

function readMapping(message: Buffer): StunMapping | undefined {
  let offset = HEADER_LENGTH;
  while (offset + 4 <= message.length) {
    const type = message.readUInt16BE(offset);
    const length = message.readUInt16BE(offset + 2);
    const value = offset + 4;
    if (type === XOR_MAPPED_ADDRESS && length >= 8 && value + 8 <= message.length && message[value + 1] === IPV4) {
      const address = (message.readUInt32BE(value + 4) ^ MAGIC_COOKIE) >>> 0;
      return {
        address: [24, 16, 8, 0].map((shift) => (address >>> shift) & 0xff).join('.'),
        port: message.readUInt16BE(value + 2) ^ (MAGIC_COOKIE >>> 16),
      };
    }
    offset = value + Math.ceil(length / 4) * 4;
  }
  return undefined;
}
