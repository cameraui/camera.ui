import axios from 'axios';

import { unitSystem } from '@/common/units.js';
import { dataOrNull } from '@/api/errors.js';
import { i18n } from '@/i18n/index.js';
import { axiosInstance as api } from '..';

import type { TunnelAddresses } from '@/connection/types.js';
import type { UpdateServerInput } from '@/schemas/server.schema.js';
import type { UnitSystem } from '@camera.ui/sdk';
import type { CustomCertificateState, DBLocation, DBServer, DiagnosticStatus, Go2RtcInfo, LanguageAbbreviations, MethodKeys, ServerInfo } from '@shared/types';
import type { AxiosResponse } from 'axios';
import type { AckResponse } from '..';

export async function getServerInfo(): Promise<ServerInfo> {
  const response: AxiosResponse<ServerInfo> = await api.get('/server');
  return response.data;
}

export async function patchServerInfo(systemData: Partial<DBServer>): Promise<DBServer> {
  const response: AxiosResponse<DBServer> = await api.patch('/server', systemData);
  return response.data;
}

export async function setServerLanguage(language: LanguageAbbreviations): Promise<{ language: LanguageAbbreviations }> {
  const response: AxiosResponse<{ language: LanguageAbbreviations }> = await api.put('/server/language', { language });
  return response.data;
}

export async function getUnitSystem(): Promise<UnitSystem> {
  const response: AxiosResponse<{ unitSystem: UnitSystem }> = await api.get('/server/unit-system');
  return response.data.unitSystem;
}

export async function loadUnitSystem(): Promise<void> {
  unitSystem.value = await getUnitSystem();
}

export async function setUnitSystem(system: UnitSystem): Promise<UnitSystem> {
  const response: AxiosResponse<{ unitSystem: UnitSystem }> = await api.put('/server/unit-system', { unitSystem: system });
  return response.data.unitSystem;
}

export async function getServerLocation({ signal }: { signal: AbortSignal }): Promise<DBLocation | null> {
  const response: AxiosResponse<{ location: DBLocation | null }> = await api.get('/server/location', { signal });
  return response.data.location;
}

export async function setServerLocation(location: DBLocation | null): Promise<void> {
  await api.put('/server/location', { location });
}

export async function getCertificate(): Promise<CustomCertificateState> {
  const response: AxiosResponse<CustomCertificateState> = await api.get('/server/certificate');
  return response.data;
}

export async function uploadCertificate(files: { cert: File; key: File; chain?: File }): Promise<CustomCertificateState> {
  const form = new FormData();
  form.append('cert', files.cert);
  form.append('key', files.key);
  if (files.chain) form.append('chain', files.chain);

  const response: AxiosResponse<CustomCertificateState> = await api.post('/server/certificate', form);
  return response.data;
}

export async function removeCertificate(): Promise<CustomCertificateState> {
  const response: AxiosResponse<CustomCertificateState> = await api.delete('/server/certificate');
  return response.data;
}

export async function getServerEndpointsFn(): Promise<TunnelAddresses> {
  const response: AxiosResponse<TunnelAddresses> = await api.get('/server/endpoints');
  return response.data;
}

export async function updateServerFn({ serverData }: { serverData: UpdateServerInput }): Promise<AckResponse> {
  const { confirmWorkers, ...data } = serverData;
  const response: AxiosResponse<AckResponse> = await api.post('/server/update', confirmWorkers ? serverData : data, { timeout: 31 * 60_000 });
  return response.data;
}

export async function checkVersion({ signal }: { signal: AbortSignal }): Promise<{ versions: string[]; 'dist-tags': Record<string, string> }> {
  const response: AxiosResponse<{ versions: string[]; 'dist-tags': Record<string, string> }> = await api.get('/server/version', { signal });
  return response.data;
}

export async function getServerChangelogFn({ version, signal }: { version: string; signal: AbortSignal }): Promise<string | null> {
  return dataOrNull<string>(api.get('/server/changelog', { params: { version }, signal }));
}

export async function clearLogFn(source?: string): Promise<AckResponse> {
  const params = source && source !== 'all' ? { source } : undefined;
  const response: AxiosResponse<AckResponse> = await api.delete('/server/log', { params });
  return response.data;
}

export async function downloadLogFn({ signal, source }: { signal: AbortSignal; source?: string }): Promise<BlobPart> {
  const params = source && source !== 'all' ? { source } : undefined;
  const response: AxiosResponse<BlobPart> = await api.get('/server/log/download', { signal, params });
  return response.data;
}

export async function downloadCertFn(): Promise<BlobPart> {
  const response: AxiosResponse<BlobPart> = await api.post('/server/cert', { responseType: 'arraybuffer' });
  return response.data;
}

export async function go2rtcInfo({ signal }: { signal: AbortSignal }): Promise<Go2RtcInfo> {
  const response: AxiosResponse<Go2RtcInfo> = await api.get('/server/go2rtc', { signal });
  return response.data;
}

export async function startDiagnostics(language: LanguageAbbreviations): Promise<DiagnosticStatus> {
  const response: AxiosResponse<DiagnosticStatus> = await api.post('/server/diagnostics', undefined, { params: { language } });
  return response.data;
}

export async function getDiagnostics(language: LanguageAbbreviations): Promise<DiagnosticStatus> {
  const response: AxiosResponse<DiagnosticStatus> = await api.get('/server/diagnostics', { params: { language } });
  return response.data;
}

export async function restartSystemFn(): Promise<AckResponse> {
  const response: AxiosResponse<AckResponse> = await api.put('/server/restart');
  return response.data;
}

export async function restartGo2RtcFn(): Promise<AckResponse> {
  const response: AxiosResponse<AckResponse> = await api.put('/server/restart/go2rtc');
  return response.data;
}

export async function resetSystemFn(): Promise<AckResponse> {
  const response: AxiosResponse<AckResponse> = await api.put('/server/reset');
  return response.data;
}

export class ServerQuery {
  private _queryClient = useQueryClient();
  private t = i18n.global.t;
  private toast = useCuiToast();

  private queryActivator = ref<{ name: MethodKeys<ServerQuery>; enabled: boolean }[]>([
    {
      name: 'downloadLogQuery',
      enabled: true,
    },
    {
      name: 'getGo2RtcInfoQuery',
      enabled: true,
    },
    {
      name: 'checkVersionQuery',
      enabled: true,
    },
    {
      name: 'getServerChangelogQuery',
      enabled: true,
    },
    {
      name: 'getServerInfoQuery',
      enabled: true,
    },
  ]);

  get queryClient() {
    return this._queryClient;
  }

  public getServerInfoQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['server'],
        queryFn: getServerInfo,
      },
      'system:read',
    );
  }

  public patchSystemInfoQuery() {
    return useMutation({
      mutationFn: patchServerInfo,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['server'], exact: true });
        this.toast.add({ severity: 'success', detail: this.t('system.server.updated'), life: 3000 });
      },
    });
  }

  public setInstanceQuery() {
    return useMutation({
      mutationFn: async ({ language, system, location }: { language?: LanguageAbbreviations; system?: UnitSystem; location?: DBLocation | null }) => {
        if (language) await setServerLanguage(language);
        if (system) unitSystem.value = await setUnitSystem(system);
        if (location !== undefined) await setServerLocation(location);
      },
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['server'], exact: true });
        await this._queryClient.refetchQueries({ queryKey: ['serverLocation'], exact: true });
        this.toast.add({ severity: 'success', detail: this.t('system.server.updated'), life: 3000 });
      },
    });
  }

  public getServerLocationQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['serverLocation'],
        queryFn: ({ signal }) => getServerLocation({ signal }),
      },
      'system:read',
    );
  }

  public updateServerQuery() {
    return useMutation({
      mutationFn: updateServerFn,
      onSuccess: async () => {
        this.toast.add({ severity: 'success', detail: this.t('system.server.updated'), life: 3000 });
      },
    });
  }

  public downloadLogQuery(source?: Ref<string> | ComputedRef<string> | string) {
    return useQueryEnhanced(
      {
        queryKey: ['logs', 'server', source ?? 'all'],
        queryFn: ({ signal }) => downloadLogFn({ signal, source: unref(source) }),
        enabled: () => this.queryActivator.value.some((query) => query.name === 'downloadLogQuery' && query.enabled),
      },
      'logs:read',
    );
  }

  public downloadCertQuery() {
    return useMutation({
      mutationFn: downloadCertFn,
    });
  }

  public clearLogQuery() {
    return useMutation({
      mutationFn: (source?: string) => clearLogFn(source),
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['logs', 'server'], exact: false });
        this.toast.add({ severity: 'success', detail: this.t('logs.page.cleared'), life: 3000 });
      },
    });
  }

  public checkVersionQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['version'],
        queryFn: ({ signal }) => checkVersion({ signal }),
        enabled: () => this.queryActivator.value.some((query) => query.name === 'checkVersionQuery' && query.enabled),
      },
      'updates:read',
    );
  }

  public getServerChangelogQuery(version: string | Ref<string> | ComputedRef<string>) {
    return useQueryEnhanced(
      {
        queryKey: ['version', 'changelog', version],
        queryFn: ({ signal }) => getServerChangelogFn({ version: unref(version), signal }),
        enabled: () => this.queryActivator.value.some((query) => query.name === 'getServerChangelogQuery' && query.enabled),
      },
      'updates:read',
    );
  }

  public getGo2RtcInfoQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['go2rtc'],
        queryFn: ({ signal }) => go2rtcInfo({ signal }),
        enabled: () => this.queryActivator.value.some((query) => query.name === 'getGo2RtcInfoQuery' && query.enabled),
      },
      'streaming:write',
    );
  }

  public restartGo2RtcQuery() {
    return useMutation({
      mutationFn: restartGo2RtcFn,
      onSuccess: async () => {
        this.toast.add({ severity: 'success', detail: this.t('system.server.go2rtc_restarted'), life: 3000 });
      },
    });
  }

  public restartServerQuery() {
    return useMutation({
      mutationFn: restartSystemFn,
      onSuccess: async () => {
        this.toast.add({ severity: 'success', detail: this.t('system.server.restarted'), life: 3000 });
      },
      onError: (error) => {
        if (axios.isCancel(error)) {
          this.toast.add({ severity: 'error', detail: error, life: 3000 });
          return;
        }
        const status = (error as { response?: { status?: number } })?.response?.status;
        if (status === undefined || status >= 500) {
          this.toast.add({ severity: 'success', detail: this.t('system.server.restarted'), life: 3000 });
          return;
        }
        this.toast.add({ severity: 'error', detail: error, life: 3000 });
      },
    });
  }

  public resetServerQuery() {
    return useMutation({
      mutationFn: resetSystemFn,
      onSuccess: async () => {
        this.toast.add({ severity: 'success', detail: this.t('system.server.was_reset'), life: 3000 });
      },
    });
  }

  public toggleQueryActivator(name: MethodKeys<ServerQuery>, state: boolean) {
    const query = this.queryActivator.value.find((query) => query.name === name);

    if (query) {
      query.enabled = state;
    }

    return this;
  }
}
