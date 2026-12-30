import type { RoleView } from '@shared/types';

export interface RoleFormProps {
  role: Pick<RoleView, 'name' | 'rights' | 'users'> & Partial<Pick<RoleView, 'id'>>;
  takenNames: string[];
  readOnly?: boolean;
}
