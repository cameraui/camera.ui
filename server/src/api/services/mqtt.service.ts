import { inject } from '../../container.js';

import type { Access } from '../../access/access.js';
import type { MqttManager } from '../../mqtt/manager.js';
import type { MqttInfo, MqttStatus, MqttTestResult } from '../../mqtt/types.js';
import type { Database } from '../database/index.js';
import type { DBMqtt } from '../database/types.js';
import type { PatchMqttInput } from '../schemas/mqtt.schema.js';

export class MqttService {
  private dbs: Database;

  constructor() {
    this.dbs = inject('dbs');
  }

  public info(access: Access): MqttInfo {
    const settings = this.settings();
    const broker = access.can('mqtt:write') ? settings.broker : { ...settings.broker, password: null };

    return {
      settings: { ...settings, broker, password: null, tls: { ...settings.tls, key: null } },
      passwordSet: !!settings.password,
      tlsKeySet: !!settings.tls.key,
      status: this.mqttManager.getStatus(),
    };
  }

  public status(): MqttStatus {
    return this.mqttManager.getStatus();
  }

  public topics(): string[] {
    return this.mqttManager.getRecentTopics();
  }

  public async patch(patch: PatchMqttInput, access: Access): Promise<MqttInfo> {
    await this.dbs.commit(this.dbs.mqttDB, 'mqtt', (current) => this.mergeSettings(current ?? this.settings(), patch));
    await this.mqttManager.applySettings();

    return this.info(access);
  }

  public async test(patch: PatchMqttInput): Promise<MqttTestResult> {
    const settings = this.mergeSettings(this.settings(), patch);
    return this.mqttManager.test(settings);
  }

  private get mqttManager(): MqttManager {
    return inject('mqttManager');
  }

  private settings(): DBMqtt {
    return this.dbs.mqttDB.get('mqtt')!;
  }

  private mergeSettings(current: DBMqtt, patch: PatchMqttInput): DBMqtt {
    const { tls, haDiscovery, broker, password, ...rest } = patch;

    return {
      ...current,
      ...rest,
      password: password === undefined ? current.password : password,
      broker: { ...current.broker, ...broker, tls: { ...current.broker.tls, ...broker?.tls } },
      tls: { ...current.tls, ...tls, ...(tls?.cert === null && { key: null }) },
      haDiscovery: { ...current.haDiscovery, ...haDiscovery },
    };
  }
}
