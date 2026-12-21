import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import * as zod from 'zod';

import { inject } from '../container.js';
import { createVapidKeys, encryptPushPayload, MAX_PUSH_PLAINTEXT, vapidAuthorization, webPushDeviceId } from '../utils/webPush.js';

import type { Notification, NotifierDevice, NotifierInterface } from '@camera.ui/sdk';
import type { Database } from '../api/database/index.js';
import type { DBWebPushDevice, DBWebPushKeys } from '../api/database/types.js';
import type { LoggerService } from '../services/logger/index.js';

const VAPID_SUBJECT = 'https://cameraui.com';
const PUSH_TTL_SECONDS = 3600;
const FOREGROUND_LEASE_MS = 15_000;
const SEND_TIMEOUT_MS = 10_000;
const PUSH_SERVICE_HOSTS = ['.googleapis.com', '.mozilla.com', '.push.apple.com', '.notify.windows.com'];
const MAX_DEVICES_PER_USER = 20;
const SEND_CONCURRENCY = 10;

const signUpSchema = zod.object({
  endpoint: zod.url({ protocol: /^https$/ }),
  keys: zod.object({ p256dh: zod.string().min(1), auth: zod.string().min(1) }),
  name: zod.string().trim().min(1).max(100),
});

export class DeviceInputError extends Error {}

interface ForegroundLease {
  deviceId: string;
  until: number;
}

export class WebPushNotifier implements NotifierInterface {
  private dbs: Database;
  private logger: LoggerService;
  private foreground = new Map<string, ForegroundLease>();

  constructor() {
    this.dbs = inject('dbs');
    this.logger = inject('logger');
  }

  public async getDevices(ownerUserIds: string[]): Promise<NotifierDevice[]> {
    return [...this.dbs.webPushDevicesDB.getRange()]
      .map(({ value }) => value)
      .filter((device) => ownerUserIds.length === 0 || ownerUserIds.includes(device.ownerUserId))
      .map(notifierDevice);
  }

  public async getDevice(deviceId: string): Promise<NotifierDevice | null> {
    const device = this.dbs.webPushDevicesDB.get(deviceId);
    return device ? notifierDevice(device) : null;
  }

  public async registerDevice(ownerUserId: string, input: Record<string, unknown>, sessionDeviceId?: string): Promise<NotifierDevice> {
    const parsed = signUpSchema.safeParse(input);
    if (!parsed.success) throw new DeviceInputError('Not a browser push subscription');
    const { endpoint, keys, name } = parsed.data;
    const host = new URL(endpoint).hostname;
    if (!PUSH_SERVICE_HOSTS.some((suffix) => host.endsWith(suffix))) throw new DeviceInputError(`${host} is not the push service of a browser`);

    const id = webPushDeviceId(endpoint);
    await this.makeRoom(ownerUserId, id);
    const device = await this.dbs.commit(this.dbs.webPushDevicesDB, id, (current) => ({
      _id: id,
      ownerUserId,
      name: current?.ownerUserId === ownerUserId ? current.name : name,
      active: current?.ownerUserId === ownerUserId ? current.active : true,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
      createdAt: current?.createdAt ?? Date.now(),
      sessionDeviceId,
    }));
    return notifierDevice(device!);
  }

  public async revokeDevice(deviceId: string): Promise<void> {
    await this.dbs.webPushDevicesDB.remove(deviceId);
  }

  public async updateDevice(deviceId: string, patch: Record<string, unknown>): Promise<NotifierDevice | null> {
    const device = await this.dbs.commit(this.dbs.webPushDevicesDB, deviceId, (current) =>
      current
        ? {
            ...current,
            ...(typeof patch.name === 'string' && patch.name.trim() && { name: patch.name.trim() }),
            ...(typeof patch.active === 'boolean' && { active: patch.active }),
          }
        : undefined,
    );
    return device ? notifierDevice(device) : null;
  }

  public async sendNotification(deviceIds: string[], n: Notification): Promise<void> {
    const keys = await this.keys();
    const failed: string[] = [];
    await inBatches(deviceIds, SEND_CONCURRENCY, async (deviceId) => {
      const device = this.dbs.webPushDevicesDB.get(deviceId);
      // a browser whose session was signed out gets nothing until it signs in again
      if (!device || !this.hasSession(device)) return;
      const host = new URL(device.endpoint).host;
      const status = await this.post(device, n, keys).catch(() => 0);
      if (status === 404 || status === 410) {
        // the browser dropped its sign-up, it signs up again when push is turned back on
        this.logger.debug(`Web push: ${host} no longer knows browser "${device.name}", removed it`);
        await this.dbs.webPushDevicesDB.remove(deviceId);
      } else if (status < 200 || status >= 300) {
        failed.push(`${host} ${status || 'unreachable'}`);
      }
    });
    if (failed.length) throw new Error(`push service failed: ${failed.join(', ')}`);
  }

  public async publicKey(): Promise<string> {
    return (await this.keys()).publicKey;
  }

  public setForeground(socketId: string, userId: string, deviceId: string | null): void {
    const device = deviceId ? this.dbs.webPushDevicesDB.get(deviceId) : undefined;
    if (device?.ownerUserId === userId) this.foreground.set(socketId, { deviceId: device._id, until: Date.now() + FOREGROUND_LEASE_MS });
    else this.foreground.delete(socketId);
  }

  public inForeground(deviceId: string): boolean {
    const now = Date.now();
    return [...this.foreground.values()].some((lease) => lease.deviceId === deviceId && lease.until > now);
  }

  public imageOwner(deviceId: string, notificationId: string, signature: string): string | undefined {
    const device = this.dbs.webPushDevicesDB.get(deviceId);
    const keys = this.dbs.webPushKeysDB.get('keys');
    if (!device || !keys || !this.hasSession(device)) return undefined;
    const expected = Buffer.from(imageSignature(keys, deviceId, notificationId));
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given) ? device.ownerUserId : undefined;
  }

  public async forgetUsers(userIds: string[]): Promise<void> {
    for (const { key, value } of this.dbs.webPushDevicesDB.getRange()) {
      if (userIds.includes(value.ownerUserId)) await this.dbs.webPushDevicesDB.remove(key);
    }
  }

  private hasSession(device: DBWebPushDevice): boolean {
    for (const { value: token } of this.dbs.tokensDB.getRange()) {
      if (token.user_id !== device.ownerUserId || token.type === 'api') continue;
      if (!device.sessionDeviceId || token.device.id === device.sessionDeviceId) return true;
    }
    return false;
  }

  private async makeRoom(ownerUserId: string, id: string): Promise<void> {
    const devices = [...this.dbs.webPushDevicesDB.getRange()].map(({ value }) => value).filter((device) => device.ownerUserId === ownerUserId && device._id !== id);
    const excess = devices.length - MAX_DEVICES_PER_USER + 1;
    if (excess <= 0) return;
    for (const device of devices.sort((a, b) => a.createdAt - b.createdAt).slice(0, excess)) await this.dbs.webPushDevicesDB.remove(device._id);
  }

  private async keys(): Promise<DBWebPushKeys> {
    const stored = this.dbs.webPushKeysDB.get('keys');
    if (stored) return stored;
    const created = await this.dbs.commit(
      this.dbs.webPushKeysDB,
      'keys',
      (current) => current ?? { ...createVapidKeys(), imageKey: randomBytes(32).toString('base64url') },
    );
    return created!;
  }

  private async post(device: DBWebPushDevice, n: Notification, keys: DBWebPushKeys): Promise<number> {
    const response = await fetch(device.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidAuthorization(device.endpoint, keys, VAPID_SUBJECT),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(PUSH_TTL_SECONDS),
        Urgency: n.silent ? 'normal' : 'high',
        // an offline browser gets only the latest push of a tag
        ...(n.tag && { Topic: createHash('sha256').update(n.tag).digest('base64url').slice(0, 32) }),
      },
      body: new Uint8Array(encryptPushPayload(this.payload(device, n, keys), device)),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.status;
  }

  private payload(device: DBWebPushDevice, n: Notification, keys: DBWebPushKeys): Buffer {
    const id = n.data?.notificationId ?? '';
    const payload = {
      id,
      title: n.title,
      body: [n.subtitle, n.body].filter(Boolean).join('\n'),
      tag: n.tag ?? id,
      silent: n.silent === true,
      url: n.deepLink ?? `/notifications?id=${encodeURIComponent(id)}`,
      image:
        n.thumbnail?.length || n.imageUrl
          ? `api/notifications/web-push/${device._id}/image/${encodeURIComponent(id)}?sig=${imageSignature(keys, device._id, id)}`
          : undefined,
    };
    const json = Buffer.from(JSON.stringify(payload));
    if (json.length <= MAX_PUSH_PLAINTEXT) return json;
    const body = Buffer.from(payload.body);
    const cut = body
      .subarray(0, Math.max(0, body.length - (json.length - MAX_PUSH_PLAINTEXT) - 8))
      .toString()
      .replace(/�$/, '');
    return Buffer.from(JSON.stringify({ ...payload, body: `${cut}…` }));
  }
}

function notifierDevice(device: DBWebPushDevice): NotifierDevice {
  return { id: device._id, ownerUserId: device.ownerUserId, name: device.name, active: device.active, metadata: { createdAt: device.createdAt } };
}

function imageSignature(keys: DBWebPushKeys, deviceId: string, notificationId: string): string {
  return createHmac('sha256', keys.imageKey).update(`${deviceId}.${notificationId}`).digest('base64url');
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>): Promise<void> {
  for (let start = 0; start < items.length; start += size) await Promise.all(items.slice(start, start + size).map(run));
}
