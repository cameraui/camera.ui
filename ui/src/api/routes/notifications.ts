import { isAxiosError } from 'axios';

import { dataOrNull } from '@/api/errors.js';
import { i18n } from '@/i18n/index.js';
import { axiosInstance as api } from '..';

import type { NotifierDevice } from '@camera.ui/sdk';
import type {
  DBNotificationSettings,
  MethodKeys,
  NotificationFilter,
  NotificationMuteScope,
  NotificationMuteState,
  NotificationPage,
  NotificationTileChoices,
  NotifierDeviceWithSource,
  ResolvedNotification,
  SourcesListing,
  StoredNotification,
} from '@shared/types';
import type { AxiosResponse } from 'axios';

export interface RegisterNotifierDeviceBody {
  pluginName: string;
  input: Record<string, unknown>;
}

export interface UpdateNotifierDevicePatch {
  name?: string;
  active?: boolean;
  muteActions?: boolean;
}

export interface NotificationListParams {
  cursor?: string;
  limit?: number;
  filter?: NotificationFilter;
  q?: string;
  source?: string;
  bell?: boolean;
}

export async function getNotificationSettingsFn({ signal }: { signal: AbortSignal }): Promise<DBNotificationSettings> {
  const response: AxiosResponse<DBNotificationSettings> = await api.get('/notifications/settings', { signal });
  return response.data;
}

export async function setNotificationSettingsFn({ settings }: { settings: DBNotificationSettings }): Promise<DBNotificationSettings> {
  const response: AxiosResponse<DBNotificationSettings> = await api.put('/notifications/settings', settings);
  return response.data;
}

export async function muteNotificationsFn({ minutes, cameraIds }: { minutes?: number; cameraIds?: string[] }): Promise<DBNotificationSettings> {
  const response: AxiosResponse<DBNotificationSettings> = await api.put('/notifications/mute', { minutes, cameraIds });
  return response.data;
}

export async function unmuteNotificationsFn({ cameraIds, scope }: { cameraIds?: string[]; scope?: NotificationMuteScope }): Promise<DBNotificationSettings> {
  const response: AxiosResponse<DBNotificationSettings> = await api.delete('/notifications/mute', { params: { cameraIds: cameraIds?.join(','), scope } });
  return response.data;
}

export async function getNotificationMuteFn({ signal }: { signal: AbortSignal }): Promise<NotificationMuteState> {
  try {
    const response: AxiosResponse<NotificationMuteState> = await api.get('/notifications/mute', { signal });
    return response.data;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return { everyone: false, user: false, cameras: [] };
    throw error;
  }
}

export async function getNotificationTileChoicesFn({ cameraId, signal }: { cameraId: string; signal: AbortSignal }): Promise<NotificationTileChoices | null> {
  return dataOrNull<NotificationTileChoices>(api.get('/notifications/tiles/choices', { params: { cameraId }, signal }));
}

export async function listNotifierDevicesFn({ signal }: { signal: AbortSignal }): Promise<NotifierDeviceWithSource[]> {
  const response: AxiosResponse<NotifierDeviceWithSource[]> = await api.get('/notifications/devices', { signal });
  return response.data;
}

export async function listNotificationSourcesFn({ signal }: { signal: AbortSignal }): Promise<SourcesListing> {
  const response: AxiosResponse<SourcesListing> = await api.get('/notifications/sources', { signal });
  return response.data;
}

export async function getNotificationHistoryFn({ signal }: { signal: AbortSignal }): Promise<ResolvedNotification[]> {
  const response: AxiosResponse<ResolvedNotification[]> = await api.get('/notifications/history', { signal });
  return response.data;
}

export async function clearNotificationHistoryFn(): Promise<void> {
  await api.delete('/notifications/history');
}

export async function listNotificationsFn(params: NotificationListParams, signal?: AbortSignal): Promise<NotificationPage> {
  const response: AxiosResponse<NotificationPage> = await api.get('/notifications', { params, signal });
  return response.data;
}

export async function getNotificationFn(id: string): Promise<StoredNotification> {
  const response: AxiosResponse<StoredNotification> = await api.get(`/notifications/${encodeURIComponent(id)}`);
  return response.data;
}

export async function markNotificationSeenFn(id: string, seen: boolean): Promise<void> {
  await api.post(`/notifications/${encodeURIComponent(id)}/${seen ? 'seen' : 'unseen'}`);
}

export async function markNotificationsSeenFn(ids?: string[]): Promise<void> {
  await api.post('/notifications/seen', { ids });
}

export async function deleteNotificationFn(id: string): Promise<void> {
  await api.delete(`/notifications/${encodeURIComponent(id)}`);
}

export async function deleteNotificationsFn(ids: string[]): Promise<void> {
  await api.post('/notifications/delete', { ids });
}

export async function clearNotificationsFn(): Promise<void> {
  await api.delete('/notifications');
}

export async function markBellSeenFn(): Promise<void> {
  await api.post('/notifications/seen', { bell: true });
}

export async function clearBellFn(): Promise<void> {
  await api.delete('/notifications', { params: { bell: true } });
}

export async function revokeNotifierDeviceFn({ deviceId }: { deviceId: string }): Promise<void> {
  await api.delete(`/notifications/devices/${encodeURIComponent(deviceId)}`);
}

export async function getWebPushKeyFn(): Promise<string> {
  const response: AxiosResponse<{ publicKey: string }> = await api.get('/notifications/web-push');
  return response.data.publicKey;
}

export async function registerNotifierDeviceFn(body: RegisterNotifierDeviceBody): Promise<NotifierDevice> {
  const response: AxiosResponse<NotifierDevice> = await api.post('/notifications/devices', body);
  return response.data;
}

export async function updateNotifierDeviceFn({ deviceId, patch }: { deviceId: string; patch: UpdateNotifierDevicePatch }): Promise<NotifierDevice> {
  const response: AxiosResponse<NotifierDevice> = await api.patch(`/notifications/devices/${encodeURIComponent(deviceId)}`, patch);
  return response.data;
}

export class NotificationsQuery {
  private _queryClient = useQueryClient();
  private t = i18n.global.t;
  private toast = useCuiToast();

  private queryActivator = ref<{ name: MethodKeys<NotificationsQuery>; enabled: boolean }[]>([
    { name: 'getSettingsQuery', enabled: true },
    { name: 'getMuteQuery', enabled: true },
    { name: 'getTileChoicesQuery', enabled: true },
    { name: 'listDevicesQuery', enabled: true },
    { name: 'listSourcesQuery', enabled: true },
    { name: 'getHistoryQuery', enabled: true },
  ]);

  get queryClient() {
    return this._queryClient;
  }

  public getSettingsQuery() {
    return useQueryEnhanced({
      queryKey: ['notifications', 'settings'],
      queryFn: ({ signal }) => getNotificationSettingsFn({ signal }),
      enabled: () => this.queryActivator.value.some((q) => q.name === 'getSettingsQuery' && q.enabled),
    });
  }

  public setSettingsQuery() {
    return useMutation({
      mutationFn: setNotificationSettingsFn,
      onSuccess: (saved) => {
        this._queryClient.setQueryData(['notifications', 'settings'], saved);
        this.toast.add({ severity: 'success', detail: this.t('common.message.settings_saved'), life: 3000 });
      },
      onError: (err: any) => {
        this.toast.add({ severity: 'error', detail: err, life: 3000 });
      },
    });
  }

  public setSettingsQuerySilent() {
    return useMutation({
      mutationFn: setNotificationSettingsFn,
      onSuccess: (saved) => {
        this._queryClient.setQueryData(['notifications', 'settings'], saved);
      },
    });
  }

  public muteQuery() {
    return useMutation({
      mutationFn: muteNotificationsFn,
      onSuccess: (saved) => {
        this._queryClient.setQueryData(['notifications', 'settings'], saved);
      },
    });
  }

  public unmuteQuery() {
    return useMutation({
      mutationFn: unmuteNotificationsFn,
      onSuccess: (saved, { scope }) => {
        this._queryClient.setQueryData(['notifications', 'settings'], saved);
        if (scope) return this._queryClient.invalidateQueries({ queryKey: ['notifications', 'mute'] });
      },
    });
  }

  public getMuteQuery() {
    return useQueryEnhanced({
      queryKey: ['notifications', 'mute'],
      queryFn: ({ signal }) => getNotificationMuteFn({ signal }),
      enabled: () => this.queryActivator.value.some((q) => q.name === 'getMuteQuery' && q.enabled),
    });
  }

  public getTileChoicesQuery(cameraId: () => string) {
    return useQueryEnhanced({
      queryKey: ['notifications', 'tileChoices', cameraId],
      queryFn: ({ signal }) => getNotificationTileChoicesFn({ cameraId: cameraId(), signal }),
      enabled: () => this.queryActivator.value.some((q) => q.name === 'getTileChoicesQuery' && q.enabled),
    });
  }

  public listDevicesQuery(enabled?: () => boolean) {
    return useQueryEnhanced({
      queryKey: ['notifications', 'devices'],
      queryFn: ({ signal }) => listNotifierDevicesFn({ signal }),
      enabled: () => (enabled?.() ?? true) && !isSharedAccount() && this.queryActivator.value.some((q) => q.name === 'listDevicesQuery' && q.enabled),
    });
  }

  public listSourcesQuery() {
    return useQueryEnhanced({
      queryKey: ['notifications', 'sources'],
      queryFn: ({ signal }) => listNotificationSourcesFn({ signal }),
      enabled: () => this.queryActivator.value.some((q) => q.name === 'listSourcesQuery' && q.enabled),
    });
  }

  public getHistoryQuery() {
    return useQueryEnhanced({
      queryKey: ['notifications', 'history'],
      queryFn: ({ signal }) => getNotificationHistoryFn({ signal }),
      enabled: () => this.queryActivator.value.some((q) => q.name === 'getHistoryQuery' && q.enabled),
    });
  }

  public clearHistoryQuery() {
    return useMutation({
      mutationFn: clearNotificationHistoryFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['notifications', 'history'] });
      },
    });
  }

  public revokeDeviceQuery() {
    return useMutation({
      mutationFn: revokeNotifierDeviceFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['notifications', 'devices'] });
        this.toast.add({ severity: 'success', detail: this.t('notification_settings.device.removed'), life: 3000 });
      },
      onError: (err: any) => {
        this.toast.add({ severity: 'error', detail: err, life: 3000 });
      },
    });
  }

  public updateDeviceQuery() {
    return useMutation({
      mutationFn: updateNotifierDeviceFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['notifications', 'devices'] });
      },
      onError: (err: any) => {
        this.toast.add({ severity: 'error', detail: err, life: 3000 });
      },
    });
  }

  public toggleQueryActivator(name: MethodKeys<NotificationsQuery>, state: boolean) {
    const query = this.queryActivator.value.find((q) => q.name === name);

    if (query) {
      query.enabled = state;
    }

    return this;
  }
}
