import { i18n } from '@/i18n/index.js';
import { axiosInstance as api } from '..';

import type { AccessRights } from '@camera.ui/sdk/internal';
import type { RoleView } from '@shared/types';
import type { AxiosResponse } from 'axios';

export interface RoleInput {
  name: string;
  rights: AccessRights;
}

export async function getRolesFn({ signal }: { signal: AbortSignal }): Promise<RoleView[]> {
  const response: AxiosResponse<RoleView[]> = await api.get('/roles', { signal });
  return response.data;
}

export async function saveRoleFn({ id, role }: { id?: string; role: RoleInput }): Promise<RoleView> {
  const response: AxiosResponse<RoleView> = id ? await api.patch(`/roles/${id}`, role) : await api.post('/roles', role);
  return response.data;
}

export async function removeRoleFn({ id }: { id: string }): Promise<void> {
  await api.delete(`/roles/${id}`);
}

export class RolesQuery {
  private readonly queryClient = useQueryClient();
  private readonly toast = useCuiToast();
  private readonly t = i18n.global.t;

  public getRolesQuery() {
    return useQueryEnhanced(
      {
        queryKey: ['roles'],
        queryFn: ({ signal }) => getRolesFn({ signal }),
        staleTime: 5000,
      },
      'users:read',
    );
  }

  public saveRoleQuery() {
    return useMutation({
      mutationFn: saveRoleFn,
      onSuccess: () => this.toast.add({ severity: 'success', detail: this.t('access.roles.saved'), life: 3000 }),
      onError: (error) => this.toast.add({ severity: 'error', detail: error, life: 5000 }),
      onSettled: () => this.refresh(),
    });
  }

  public removeRoleQuery() {
    return useMutation({
      mutationFn: removeRoleFn,
      onSuccess: () => this.toast.add({ severity: 'success', detail: this.t('access.roles.deleted'), life: 3000 }),
      onError: (error) => this.toast.add({ severity: 'error', detail: error, life: 5000 }),
      onSettled: () => this.refresh(),
    });
  }

  private async refresh(): Promise<void> {
    await this.queryClient.invalidateQueries({ queryKey: ['roles'] });
  }
}
