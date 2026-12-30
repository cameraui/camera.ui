import type { AccessRights } from '@camera.ui/sdk/internal';

export interface CuiAccessRightsProps {
  role?: AccessRights;
  partial?: boolean;
  disabled?: boolean;
}
