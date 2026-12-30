import { EventEmitter } from 'node:events';

import { AccessGate } from './accessGate.js';
import { CoreManagerProxy } from './proxy/coreManager.js';
import { DeviceManagerProxy } from './proxy/deviceManager.js';
import { DownloadManagerProxy } from './proxy/downloadManager.js';
import { NotificationManagerProxy } from './proxy/notificationManager.js';
import { SensorManagerProxy } from './proxy/sensorManager.js';
import { StorageController } from './storageController.js';

import type { Logger } from '@camera.ui/common';
import type { RPCClient } from '@camera.ui/rpc';
import type { CallerAccess, PluginAPI as PluginAPIInterface, PluginInfo } from '@camera.ui/sdk';
import type { PluginConfigDb } from './configDb.js';

export class PluginAPI extends EventEmitter implements PluginAPIInterface {
  readonly coreManager: CoreManagerProxy;
  readonly deviceManager: DeviceManagerProxy;
  readonly sensorManager: SensorManagerProxy;
  readonly downloadManager: DownloadManagerProxy;
  readonly notificationManager: NotificationManagerProxy;

  readonly _storageController: StorageController;
  readonly _accessGate: AccessGate;

  constructor(
    public readonly proxy: RPCClient,
    public readonly plugin: PluginInfo,
    public readonly storagePath: string,
    public readonly logger: Logger,
    public readonly pluginDb: PluginConfigDb,
  ) {
    super();

    this._storageController = new StorageController(this, this.proxy, this.plugin, this.pluginDb);
    this.coreManager = new CoreManagerProxy(this.proxy, this.plugin, this.logger);
    this.sensorManager = new SensorManagerProxy(this.proxy, this._storageController, this.plugin, this.logger);
    this.deviceManager = new DeviceManagerProxy(this.proxy, this._storageController, this.sensorManager, this.plugin, this.logger);
    this.downloadManager = new DownloadManagerProxy(this.proxy, this.plugin);
    this.notificationManager = new NotificationManagerProxy(this.proxy, this.plugin);
    this._accessGate = new AccessGate((userId, access) => this.coreManager.getCallerAccess(userId, access), this.logger);
  }

  public callerAccess(): CallerAccess {
    return this._accessGate.callerAccess();
  }
}
