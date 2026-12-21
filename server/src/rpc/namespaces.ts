export interface CoreManagerNamespaces {
  coreManagerSubject: string;
  coreManagerRpc: string;
}

export interface DeviceManagerNamespaces {
  deviceManagerSubject: string;
  deviceManagerRpc: string;
}

export interface FrameWorkerNamespaces {
  frameWorkerChildRpc: string;
  frameWorkerChild: string;
}

export interface PluginNamespaces {
  pluginDeviceManagerSubject: string;
  pluginChildRpc: string;
  pluginChild: string;
  pluginStorageRpc: string;
  pluginConfigStoreRpc: string;
}

export interface CameraNamespaces {
  cameraSubject: string;
  cameraStateSubject: string;
  cameraControllerRpc: string;
}

export interface PluginCameraNamespaces {
  cameraInterfacesRpc: string;
  cameraStorageRpc: string;
  cameraImplRpc: string;
}

export interface PluginSensorNamespaces {
  sensorStorageRpc: string;
}

export interface SensorRegistryNamespaces {
  sensorsSubject: string;
  sensorsRpc: string;
  privateDetectionsSubject: string;
}

export interface SensorCameraViewNamespaces {
  sensorWriteSubject: string;
}

export interface SensorEventNamespaces {
  sensorSubject: string;
  sensorStateSubject: string;
  sensorPrivateSubject: string;
}

export interface SensorProviderNamespaces {
  sensorRpc: string;
}

export interface FrameWorkerDetectionNamespaces {
  detectionRpc: string;
}

export interface DetectionEventNamespaces {
  detectionEventSubject: string;
  activitySubject: string;
}

export interface TerminalManagerNamespaces {
  terminalManagerSubject: string;
  terminalManagerRpc: string;
}

export interface SensorDiscoveryNamespaces {
  sensorDiscoverySubject: string;
}

export interface DiscoveryManagerNamespaces {
  discoveryManagerSubject: string;
  discoveryManagerRpc: string;
}

export interface DownloadManagerNamespaces {
  downloadManagerRpc: string;
}

export interface NotificationManagerNamespaces {
  notificationsPublishSubject: string;
}

export const SUBJECT_TOKEN = /^[\w-]+$/;

export const AGENT_ID = /^[0-9a-f]{16}$/;

export class NamespaceManager {
  static coreManagerNamespaces(): CoreManagerNamespaces {
    return {
      coreManagerSubject: 'coreManager.subscriber',
      coreManagerRpc: 'coreManager.rpc',
    };
  }

  static deviceManagerNamespaces(): DeviceManagerNamespaces {
    return {
      deviceManagerSubject: 'deviceManager.subscriber',
      deviceManagerRpc: 'deviceManager.rpc',
    };
  }

  static sensorDiscoveryNamespaces(): SensorDiscoveryNamespaces {
    return {
      sensorDiscoverySubject: 'sensorDiscovery.subscriber',
    };
  }

  static discoveryManagerNamespaces(): DiscoveryManagerNamespaces {
    return {
      discoveryManagerSubject: 'discoveryManager.subscriber',
      discoveryManagerRpc: 'discoveryManager.rpc',
    };
  }

  static pluginNamespaces(pluginId: string): PluginNamespaces {
    return {
      pluginDeviceManagerSubject: `plugin.${pluginId}.deviceManager.subscriber`,
      pluginChildRpc: `plugin.${pluginId}.child.rpc`,
      pluginChild: `plugin.${pluginId}.child`,
      pluginStorageRpc: `plugin.${pluginId}.storage.rpc`,
      pluginConfigStoreRpc: `plugin.${pluginId}.configstore.rpc`,
    };
  }

  static pluginFileServeRpc(pluginId: string): string {
    return `plugin.${pluginId}.fileserve.rpc`;
  }

  static pluginPipeRpc(pluginId: string): string {
    return `plugin.${pluginId}.pipe.rpc`;
  }

  static cameraNamespaces(cameraId: string): CameraNamespaces {
    return {
      cameraSubject: `camera.${cameraId}.subscriber`,
      cameraStateSubject: `camera.${cameraId}.state`,
      cameraControllerRpc: `camera.${cameraId}.controller.rpc`,
    };
  }

  static frameWorkerNamespaces(cameraId: string): FrameWorkerNamespaces {
    return {
      frameWorkerChildRpc: `camera.${cameraId}.frameWorker.child.rpc`,
      frameWorkerChild: `camera.${cameraId}.frameWorker.child`,
    };
  }

  static pluginCameraNamespaces(pluginId: string, cameraId: string): PluginCameraNamespaces {
    return {
      cameraInterfacesRpc: `plugin.${pluginId}.camera.${cameraId}.cameraInterfaces.rpc`,
      cameraStorageRpc: `plugin.${pluginId}.camera.${cameraId}.cameraStorage.rpc`,
      cameraImplRpc: `plugin.${pluginId}.camera.${cameraId}.impl.rpc`,
    };
  }

  static pluginSensorNamespaces(pluginId: string, sensorId: string): PluginSensorNamespaces {
    return {
      sensorStorageRpc: `plugin.${pluginId}.sensor.${sensorId}.storage.rpc`,
    };
  }

  static sensorRegistryNamespaces(): SensorRegistryNamespaces {
    return {
      sensorsSubject: 'sensors.subject',
      sensorsRpc: 'sensors.rpc',
      privateDetectionsSubject: 'sensor.*.private',
    };
  }

  static sensorCameraViewNamespaces(cameraId: string): SensorCameraViewNamespaces {
    return {
      sensorWriteSubject: `camera.${cameraId}.sensors.writes`,
    };
  }

  static sensorEventNamespaces(sensorId: string): SensorEventNamespaces {
    return {
      sensorSubject: `sensor.${sensorId}.subject`,
      sensorStateSubject: `sensor.${sensorId}.state`,
      sensorPrivateSubject: `sensor.${sensorId}.private`,
    };
  }

  static sensorProviderNamespaces(pluginId: string, sensorId: string): SensorProviderNamespaces {
    return {
      sensorRpc: `plugin.${pluginId}.sensor.${sensorId}.rpc`,
    };
  }

  static frameWorkerDetectionNamespaces(cameraId: string): FrameWorkerDetectionNamespaces {
    return {
      detectionRpc: `camera.${cameraId}.frameWorker.detection.rpc`,
    };
  }

  static detectionEventNamespaces(cameraId: string): DetectionEventNamespaces {
    return {
      detectionEventSubject: `camera.${cameraId}.events.subject`,
      activitySubject: `camera.${cameraId}.activity.subject`,
    };
  }

  static terminalManagerNamespaces(): TerminalManagerNamespaces {
    return {
      terminalManagerSubject: 'terminalManager.subscriber',
      terminalManagerRpc: 'terminalManager.rpc',
    };
  }

  static downloadManagerNamespaces(): DownloadManagerNamespaces {
    return {
      downloadManagerRpc: 'downloadManager.rpc',
    };
  }

  static notificationManagerNamespaces(): NotificationManagerNamespaces {
    return {
      notificationsPublishSubject: 'notifications.publish',
    };
  }

  static workerAgentRpc(agentId: string): string {
    return `worker.${agentId}.rpc`;
  }

  static workerManagerRpc(agentId: string): string {
    return `workers.${agentId}.manager.rpc`;
  }

  static sharedWorkerManagerRpc(): string {
    return 'workers.manager.rpc';
  }

  static workerSync(agentId: string): string {
    return `worker.${agentId}.sync`;
  }

  static workerLinkSubject(agentId: string): string {
    return `worker.${agentId}.link`;
  }

  static workerDisconnect(agentId: string): string {
    return `workers.${agentId}.disconnect`;
  }

  static sharedWorkerDisconnect(): string {
    return 'workers.disconnect';
  }

  static workerLogs(agentId: string): string {
    return `workers.${agentId}.logs`;
  }

  static sharedWorkerLogs(): string {
    return 'workers.logs';
  }
}
