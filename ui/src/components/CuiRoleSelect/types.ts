import type { RoleView } from '@shared/types';

export interface CuiRoleSelectProps {
  roles: RoleView[];
  label: string;
  admin?: boolean;
  disabled?: boolean;
}
