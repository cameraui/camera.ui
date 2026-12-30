import { keepPreviousData, useInfiniteQuery } from '@tanstack/vue-query';

import { i18n } from '@/i18n/index.js';
import { axiosInstance as api } from '..';

import type { AuditPage, AuditResult, AuditSettingsView } from '@shared/types';
import type { AxiosResponse } from 'axios';

export interface AuditFilter {
  user?: string;
  camera?: string;
  area?: string;
  result?: AuditResult;
  search?: string;
  from?: number;
}

export async function getAuditFn({ filter, cursor, signal }: { filter: AuditFilter; cursor?: string; signal: AbortSignal }): Promise<AuditPage> {
  const response: AxiosResponse<AuditPage> = await api.get('/audit', { params: { ...filter, cursor }, signal });
  return response.data;
}

export async function getAuditSettingsFn({ signal }: { signal: AbortSignal }): Promise<AuditSettingsView> {
  const response: AxiosResponse<AuditSettingsView> = await api.get('/audit/settings', { signal });
  return response.data;
}

export async function patchAuditSettingsFn({ retentionDays }: { retentionDays: number }): Promise<AuditSettingsView> {
  const response: AxiosResponse<AuditSettingsView> = await api.patch('/audit/settings', { retentionDays });
  return response.data;
}

export class AuditQuery {
  private readonly queryClient = useQueryClient();
  private readonly toast = useCuiToast();
  private readonly t = i18n.global.t;

  public getAuditQuery(filter: Ref<AuditFilter>) {
    return useInfiniteQuery({
      queryKey: ['audit', filter],
      queryFn: ({ pageParam, signal }) => getAuditFn({ filter: filter.value, cursor: pageParam, signal }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: ({ next }) => next,
      enabled: () => can('audit:read'),
      staleTime: 0,
      placeholderData: keepPreviousData,
    });
  }

  public getAuditSettingsQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['auditSettings'],
        queryFn: ({ signal }) => getAuditSettingsFn({ signal }),
      },
      'audit:read',
    );
  }

  public patchAuditSettingsQuery() {
    return useMutation({
      mutationFn: patchAuditSettingsFn,
      onSuccess: () => this.toast.add({ severity: 'success', detail: this.t('audit.retention.saved'), life: 3000 }),
      onError: (error) => this.toast.add({ severity: 'error', detail: error, life: 5000 }),
      onSettled: () => this.queryClient.invalidateQueries({ queryKey: ['auditSettings'] }),
    });
  }
}
