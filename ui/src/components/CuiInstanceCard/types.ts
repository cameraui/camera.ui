import type { InstanceReachability } from '@/components/CuiInstanceSwitcher/types.js';

export interface InstanceInfo {
  id: string;
  name: string;
  url: string;
  status: InstanceReachability;
  active: boolean;
  favorite: boolean;
  hasCredentials: boolean;
  pending2fa?: boolean;
  untrustedCertificate?: boolean;
  version?: string;
  lastUpdatedAt?: number;
  cameras?: {
    total: number;
    online: number;
    recording: number;
  };
  resources?: {
    cpuUsage: number;
    memUsed: number;
    memTotal: number;
    diskUsed: number;
    diskTotal: number;
  };
}

export interface CuiInstanceCardProps {
  instance: InstanceInfo;
  menuOpen?: boolean;
  selectionMode?: boolean;
  selected?: boolean;
}

export interface CuiInstanceCardEmits {
  (e: 'toggle-favorite'): void;
  (e: 'open-menu', event: Event): void;
}
