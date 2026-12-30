import { useConnection } from '@/connection/index.js';
import { axiosInstance as api } from '..';

import { isAxiosError } from '@/api/errors.js';
import { i18n } from '@/i18n/index.js';
import type { LoginUserData } from '@/connection/index.js';
import type { LoginUserInput } from '@/schemas/users.schema.js';
import type {
  AccountAppInfo,
  ApiTokenCreatedResponse,
  ApiTokenInfo,
  ConnectedAppInfo,
  JwtTokenResponse,
  LogoutResponse,
  MethodKeys,
  OAuthConsentRequest,
  PaginationQuery,
  ScopedRights,
  SessionInfo,
  SessionResponse,
  TwoFactorBackupCodesResponse,
  TwoFactorPendingResponse,
  TwoFactorSetupResponse,
  TwoFactorStatusResponse,
  UserData,
} from '@shared/types';
import type { AxiosResponse } from 'axios';

export type LoginResponse = UserData | TwoFactorPendingResponse;

export async function checkFn(signal?: AbortSignal): Promise<SessionResponse> {
  const endpoint = useConnection().endpoint.value ?? window.location.origin;
  const response: AxiosResponse<SessionResponse> = await api.get('/tunnel/check', {
    signal,
    baseURL: endpoint,
  });
  return response.data;
}

export async function getMeFn(): Promise<LoginUserData> {
  const response: AxiosResponse<LoginUserData> = await api.get('/auth/me');
  return response.data;
}

export async function ensurePushTokenFn(current?: string): Promise<string> {
  const response: AxiosResponse<{ token: string }> = await api.post('/auth/push-token', { current });
  return response.data.token;
}

export async function listSessionsFn({ parameter, signal }: { parameter: PaginationQuery; signal: AbortSignal }): Promise<SessionInfo[]> {
  const response: AxiosResponse<{ result: SessionInfo[] }> = await api.get('/auth/sessions', {
    params: parameter,
    signal,
  });
  return response.data.result ?? [];
}

export async function listAllSessionsFn({ parameter, signal }: { parameter: PaginationQuery; signal: AbortSignal }): Promise<SessionInfo[]> {
  const response: AxiosResponse<{ result: SessionInfo[] }> = await api.get('/auth/sessions/all', {
    params: parameter,
    signal,
  });
  return response.data.result ?? [];
}

export async function revokeSessionFn({ id }: { id: string }): Promise<void> {
  await api.delete(`/auth/sessions/${id}`);
}

export async function revokeOtherSessionsFn(): Promise<void> {
  await api.delete('/auth/sessions');
}

export async function listApiTokensFn(signal?: AbortSignal): Promise<ApiTokenInfo[]> {
  const response: AxiosResponse<ApiTokenInfo[]> = await api.get('/auth/tokens', { signal });
  return response.data ?? [];
}

export async function startPreviewFn({ username }: { username: string }): Promise<void> {
  await api.put('/auth/preview', { username });
}

export async function endPreviewFn(): Promise<void> {
  await api.delete('/auth/preview');
}

export async function createApiTokenFn({ name, limit }: { name: string; limit?: ScopedRights }): Promise<ApiTokenCreatedResponse> {
  const response: AxiosResponse<ApiTokenCreatedResponse> = await api.post('/auth/tokens', { name, limit });
  return response.data;
}

export async function revokeApiTokenFn({ id }: { id: string }): Promise<void> {
  await api.delete(`/auth/tokens/${id}`);
}

export async function listConnectedAppsFn(signal?: AbortSignal): Promise<ConnectedAppInfo[]> {
  try {
    const response: AxiosResponse<ConnectedAppInfo[]> = await api.get('/oauth/apps', { signal });
    return response.data ?? [];
  } catch (error) {
    // the app can be newer than the server it talks to
    if (isAxiosError(error) && error.response?.status === 404) return [];
    throw error;
  }
}

export async function listAllConnectedAppsFn(signal?: AbortSignal): Promise<AccountAppInfo[]> {
  try {
    const response: AxiosResponse<AccountAppInfo[]> = await api.get('/oauth/apps/all', { signal });
    return response.data ?? [];
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return [];
    throw error;
  }
}

export async function removeConnectedAppFn({ id }: { id: string }): Promise<void> {
  await api.delete(`/oauth/apps/${id}`);
}

export async function getConsentRequestFn(id: string): Promise<OAuthConsentRequest> {
  const response: AxiosResponse<OAuthConsentRequest> = await api.get(`/oauth/requests/${encodeURIComponent(id)}`);
  return response.data;
}

export async function answerConsentRequestFn({ id, approve }: { id: string; approve: boolean }): Promise<string> {
  const response: AxiosResponse<{ redirect: string }> = await api.post(`/oauth/requests/${encodeURIComponent(id)}`, { approve });
  return response.data.redirect;
}

export async function loginFn({ loginInformation }: { loginInformation: LoginUserInput }): Promise<LoginResponse> {
  const response: AxiosResponse<LoginResponse> = await api.post('/auth/login', loginInformation);
  return response.data;
}

export async function verify2FAFn({ tempToken, code }: { tempToken: string; code: string }): Promise<UserData> {
  const response: AxiosResponse<UserData> = await api.post('/auth/verify-2fa', { tempToken, code });
  return response.data;
}

export async function get2FAStatusFn(signal?: AbortSignal): Promise<TwoFactorStatusResponse> {
  const response: AxiosResponse<TwoFactorStatusResponse> = await api.get('/auth/2fa/status', { signal });
  return response.data;
}

export async function setup2FAFn(input: { currentPassword?: string }): Promise<TwoFactorSetupResponse> {
  const response: AxiosResponse<TwoFactorSetupResponse> = await api.post('/auth/2fa/setup', input);
  return response.data;
}

export async function enable2FAFn({ code }: { code: string }): Promise<TwoFactorBackupCodesResponse> {
  const response: AxiosResponse<TwoFactorBackupCodesResponse> = await api.post('/auth/2fa/enable', { code });
  return response.data;
}

export async function disable2FAFn(input: { code: string; currentPassword: string }): Promise<void> {
  await api.post('/auth/2fa/disable', input);
}

export async function regenerateBackupCodesFn(input: { code: string; currentPassword: string }): Promise<TwoFactorBackupCodesResponse> {
  const response: AxiosResponse<TwoFactorBackupCodesResponse> = await api.post('/auth/2fa/backup-codes', input);
  return response.data;
}

export async function logoutFn(): Promise<LogoutResponse> {
  const response: AxiosResponse<LogoutResponse> = await api.post('/auth/logout');
  return response.data;
}

export async function refreshFn({ refresh_token, signal }: { refresh_token: string; signal?: AbortSignal }): Promise<JwtTokenResponse> {
  // without the timeout a refresh on a stale endpoint hangs 60-75 s in WebKit and holds the refresh lock
  const response: AxiosResponse<JwtTokenResponse> = await api.post('/auth/refresh', { refresh_token: refresh_token }, { timeout: 10_000, signal });

  return response.data;
}

export class AuthQuery {
  private _queryClient = useQueryClient();
  private t = i18n.global.t;
  private toast = useCuiToast();

  private queryActivator = ref<{ name: MethodKeys<AuthQuery>; enabled: boolean }[]>([
    {
      name: 'checkQuery',
      enabled: true,
    },
    {
      name: 'listSessionsQuery',
      enabled: true,
    },
    {
      name: 'listAllSessionsQuery',
      enabled: true,
    },
    {
      name: 'get2FAStatusQuery',
      enabled: true,
    },
    {
      name: 'listApiTokensQuery',
      enabled: true,
    },
    {
      name: 'listConnectedAppsQuery',
      enabled: true,
    },
    {
      name: 'listAllConnectedAppsQuery',
      enabled: true,
    },
  ]);

  get queryClient() {
    return this._queryClient;
  }

  public checkQuery() {
    return useQueryEnhanced({
      queryKey: ['auth', 'check'],
      queryFn: ({ signal }) => checkFn(signal),
      enabled: () => this.queryActivator.value.some((query) => query.name === 'checkQuery' && query.enabled),
    });
  }

  public listSessionsQuery(pagination: PaginationQuery | Ref<PaginationQuery> | ComputedRef<PaginationQuery>) {
    return useQueryEnhanced({
      queryKey: ['auth', 'sessions', pagination],
      queryFn: ({ signal }) => listSessionsFn({ parameter: unref(pagination), signal }),
      placeholderData: (previousData: any) => previousData,
      enabled: () => this.queryActivator.value.some((query) => query.name === 'listSessionsQuery' && query.enabled),
    });
  }

  public listAllSessionsQuery(pagination: PaginationQuery | Ref<PaginationQuery> | ComputedRef<PaginationQuery>) {
    return useQueryEnhanced(
      {
        queryKey: ['auth', 'sessions', 'all', pagination],
        queryFn: ({ signal }) => listAllSessionsFn({ parameter: unref(pagination), signal }),
        placeholderData: (previousData: any) => previousData,
        enabled: () => this.queryActivator.value.some((query) => query.name === 'listAllSessionsQuery' && query.enabled),
      },
      'users:read',
    );
  }

  public loginQuery() {
    return useMutation({
      mutationFn: loginFn,
      onError: () => {
        // the global handler would log out, Login.vue shows the error
      },
    });
  }

  public logoutQuery() {
    return useMutation({
      mutationFn: logoutFn,
    });
  }

  public revokeSessionQuery() {
    return useMutation({
      mutationFn: revokeSessionFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', 'sessions'] });
        this.toast.add({ severity: 'success', detail: this.t('account.user.signed_out'), life: 3000 });
      },
    });
  }

  public revokeOtherSessionsQuery() {
    return useMutation({
      mutationFn: revokeOtherSessionsFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', 'sessions'] });
        this.toast.add({ severity: 'success', detail: this.t('account.session.others_signed_out'), life: 3000 });
      },
    });
  }

  public listApiTokensQuery() {
    return useQueryEnhanced({
      queryKey: ['auth', 'apiTokens'],
      queryFn: ({ signal }) => listApiTokensFn(signal),
      enabled: () => this.queryActivator.value.some((query) => query.name === 'listApiTokensQuery' && query.enabled),
    });
  }

  public startPreviewQuery() {
    return useMutation({
      mutationFn: startPreviewFn,
      onSuccess: () => useAuthStore().refreshUser(),
      onError: (error) => this.toast.add({ severity: 'error', detail: error, life: 5000 }),
    });
  }

  public endPreviewQuery() {
    return useMutation({
      mutationFn: endPreviewFn,
      onSuccess: () => useAuthStore().refreshUser(),
      onError: (error) => this.toast.add({ severity: 'error', detail: error, life: 5000 }),
    });
  }

  public createApiTokenQuery() {
    return useMutation({
      mutationFn: createApiTokenFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', 'apiTokens'] });
      },
    });
  }

  public revokeApiTokenQuery() {
    return useMutation({
      mutationFn: revokeApiTokenFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', 'apiTokens'] });
        this.toast.add({ severity: 'success', detail: this.t('account.token.revoked'), life: 3000 });
      },
    });
  }

  public listConnectedAppsQuery() {
    return useQueryEnhanced({
      queryKey: ['auth', 'connectedApps'],
      queryFn: ({ signal }) => listConnectedAppsFn(signal),
      enabled: () => this.queryActivator.value.some((query) => query.name === 'listConnectedAppsQuery' && query.enabled),
    });
  }

  public listAllConnectedAppsQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['auth', 'connectedApps', 'all'],
        queryFn: ({ signal }) => listAllConnectedAppsFn(signal),
        enabled: () => this.queryActivator.value.some((query) => query.name === 'listAllConnectedAppsQuery' && query.enabled),
      },
      'users:read',
    );
  }

  public removeConnectedAppQuery() {
    return useMutation({
      mutationFn: removeConnectedAppFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', 'connectedApps'] });
        this.toast.add({ severity: 'success', detail: this.t('account.app.disconnected'), life: 3000 });
      },
    });
  }

  public refreshQuery() {
    return useMutation({
      mutationFn: refreshFn,
    });
  }

  public verify2FAQuery() {
    return useMutation({
      mutationFn: verify2FAFn,
      onError: () => {
        // the global handler would log out on a 2FA 401, Login.vue shows the error
      },
    });
  }

  public get2FAStatusQuery() {
    return useQueryEnhanced({
      queryKey: ['auth', '2fa', 'status'],
      queryFn: ({ signal }) => get2FAStatusFn(signal),
      enabled: () => this.queryActivator.value.some((query) => query.name === 'get2FAStatusQuery' && query.enabled),
    });
  }

  public setup2FAQuery() {
    return useMutation({
      mutationFn: setup2FAFn,
    });
  }

  public enable2FAQuery() {
    return useMutation({
      mutationFn: enable2FAFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', '2fa', 'status'] });
      },
    });
  }

  public disable2FAQuery() {
    return useMutation({
      mutationFn: disable2FAFn,
      onSuccess: async () => {
        await this._queryClient.refetchQueries({ queryKey: ['auth', '2fa', 'status'] });
      },
    });
  }

  public regenerateBackupCodesQuery() {
    return useMutation({
      mutationFn: regenerateBackupCodesFn,
    });
  }

  public toggleQueryActivator(name: MethodKeys<AuthQuery>, state: boolean) {
    const query = this.queryActivator.value.find((query) => query.name === name);

    if (query) {
      query.enabled = state;
    }

    return this;
  }
}
