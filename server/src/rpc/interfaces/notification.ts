export interface NotifyResult {
  pluginName: string;
  deviceId: string;
  ok: boolean;
  held?: boolean;
  error?: string;
}
