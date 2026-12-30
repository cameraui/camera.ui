import { isEqual } from '@camera.ui/common/utils';

import { accessOfUser } from '../../access/grants.js';
import { inject } from '../../container.js';
import { isMuteActive } from '../../manager/types.js';

import type { NotifierDevice } from '@camera.ui/sdk';
import type { Access } from '../../access/access.js';
import type { NotifierDeviceWithSource, SourcesListing } from '../../manager/types.js';
import type { ProxyServer } from '../../rpc/index.js';
import type { Database } from '../database/index.js';
import type { DBNotificationSettings, StoredNotification } from '../database/types.js';
import type { NotificationListQueryInput, NotificationMuteScope } from '../schemas/notifications.schema.js';
import type { NotificationMuteState, NotificationPage } from '../types/index.js';

export interface RegisterDeviceInput {
  pluginName: string;
  input: Record<string, unknown>;
}

export class NotificationsService {
  private dbs: Database;
  private proxyServer: ProxyServer;

  constructor() {
    this.dbs = inject('dbs');
    this.proxyServer = inject('proxy');
  }

  public async getSettings(userId: string): Promise<DBNotificationSettings> {
    const stored = this.dbs.notificationsDB.get(userId);
    if (stored) return stored;
    return {
      _id: userId,
      enabled: false,
    };
  }

  public async setSettings(userId: string, settings: DBNotificationSettings): Promise<void> {
    if (settings._id !== userId) {
      // plugins reach this over RPC
      throw new Error(`settings._id "${settings._id}" does not match userId "${userId}"`);
    }
    const bell = this.dbs.notificationsDB.get(userId)?.bell;
    await this.dbs.notificationsDB.put(userId, settings);
    if (!isEqual(bell, settings.bell)) this.proxyServer.notificationManager.bellChanged(userId);
  }

  public async patchSettings(userId: string, patch: Partial<Omit<DBNotificationSettings, '_id'>>): Promise<void> {
    await this.dbs.commit(this.dbs.notificationsDB, userId, (current) => ({ ...(current ?? { _id: userId, enabled: false }), ...patch, _id: userId }));
  }

  public async mute(userId: string, minutes: number | undefined, cameraIds?: string[]): Promise<DBNotificationSettings> {
    const until = minutes ? Date.now() + minutes * 60_000 : null;
    return this.commitMute(userId, (settings) =>
      cameraIds
        ? { ...settings, mutedCameras: { ...activeCameraMutes(settings), ...Object.fromEntries(cameraIds.map((cameraId) => [cameraId, until])) } }
        : { ...settings, mutedUntil: until },
    );
  }

  public async unmute(userId: string, cameraIds?: string[]): Promise<DBNotificationSettings> {
    const cameras = [...this.dbs.camerasDB.getRange()].map(({ value }) => value._id);
    return this.commitMute(userId, ({ mutedUntil, ...settings }) => {
      if (!cameraIds) return settings;
      const muted = activeCameraMutes(settings);
      if (isMuteActive(mutedUntil, Date.now())) for (const cameraId of cameras) muted[cameraId] = laterEnd(muted[cameraId], mutedUntil!);
      const mutedCameras = Object.fromEntries(Object.entries(muted).filter(([cameraId]) => !cameraIds.includes(cameraId)));
      return { ...settings, mutedCameras };
    });
  }

  public muteState(userId: string, access: Access): NotificationMuteState {
    return this.proxyServer.notificationManager.muteState(userId, access);
  }

  public async liftMute(userId: string, scope: NotificationMuteScope): Promise<DBNotificationSettings> {
    await this.proxyServer.notificationManager.liftMute(userId, scope);
    return this.getSettings(userId);
  }

  public async listDevices(userId: string, access: Access): Promise<NotifierDeviceWithSource[]> {
    return this.proxyServer.notificationManager.listAllDevices(userId, access);
  }

  public listSources(access: Access): SourcesListing {
    return this.proxyServer.notificationManager.listSources(access);
  }

  public getHistory(userId: string, access: Access): StoredNotification[] {
    return this.proxyServer.notificationManager.getHistory(userId, access);
  }

  public list(userId: string, query: NotificationListQueryInput, access: Access): NotificationPage {
    return this.proxyServer.notificationManager.page(userId, query, access);
  }

  public get(userId: string, id: string, access: Access): StoredNotification | undefined {
    return this.proxyServer.notificationManager.getEntry(userId, id, access);
  }

  public async remove(userId: string, access: Access, ids?: string[], bell?: boolean): Promise<void> {
    await this.proxyServer.notificationManager.remove(userId, access, ids, bell);
  }

  public getHistoryImagePath(userId: string, id: string, access: Access): string | null {
    return this.proxyServer.notificationManager.getImagePath(userId, id, access);
  }

  public async webPushKey(): Promise<string> {
    return this.proxyServer.notificationManager.webPush.publicKey();
  }

  public getWebPushImagePath(deviceId: string, id: string, signature: string): string | null {
    const manager = this.proxyServer.notificationManager;
    const owner = manager.webPush.imageOwner(deviceId, id, signature);
    return owner ? manager.getImagePath(owner, id, accessOfUser(owner)) : null;
  }

  public getHistoryVideoPath(userId: string, id: string, access: Access): string | null {
    return this.proxyServer.notificationManager.getVideoPath(userId, id, access);
  }

  public async markSeen(userId: string, access: Access, ids?: string[], bell?: boolean): Promise<void> {
    await this.proxyServer.notificationManager.markSeen(userId, access, ids, bell);
  }

  public async markUnseen(userId: string, access: Access, id: string): Promise<void> {
    await this.proxyServer.notificationManager.markUnseen(userId, access, id);
  }

  public async registerDevice(userId: string, body: RegisterDeviceInput, sessionDeviceId?: string): Promise<NotifierDevice> {
    return this.proxyServer.notificationManager.registerDevice(body.pluginName, userId, body.input, sessionDeviceId);
  }

  public async revokeDevice(deviceId: string, requesterUserId: string, access: Access): Promise<void> {
    await this.proxyServer.notificationManager.revokeDevice(deviceId, requesterUserId, access);
  }

  public async updateDevice(deviceId: string, patch: Record<string, unknown>, requesterUserId: string, access: Access): Promise<NotifierDevice> {
    return this.proxyServer.notificationManager.updateDevice(deviceId, patch, requesterUserId, access);
  }

  private async commitMute(userId: string, apply: (settings: DBNotificationSettings) => DBNotificationSettings): Promise<DBNotificationSettings> {
    const settings = await this.dbs.commit(this.dbs.notificationsDB, userId, (current) => apply(current ?? { _id: userId, enabled: false }));
    this.proxyServer.notificationManager.muteChanged(userId);
    return settings!;
  }
}

function activeCameraMutes(settings: DBNotificationSettings): Record<string, number | null> {
  const now = Date.now();
  return Object.fromEntries(Object.entries(settings.mutedCameras ?? {}).filter(([, until]) => isMuteActive(until, now)));
}

function laterEnd(a: number | null | undefined, b: number | null): number | null {
  if (a === null || b === null) return null;
  return Math.max(a ?? 0, b);
}
