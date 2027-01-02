import type { DBUser } from '@shared/types';

export interface UserFormProps {
  user?: DBUser;
  onStartPassword?: (user: Pick<DBUser, 'username' | 'shared'>, startPassword: string) => void;
}
