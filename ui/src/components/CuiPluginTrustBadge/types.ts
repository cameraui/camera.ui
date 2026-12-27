import OfficialIcon from '~icons/mdi/check-decagram';
import CommunityIcon from '~icons/mdi/account-group';
import VerifiedIcon from '~icons/mdi/shield-check';

import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { Component } from 'vue';

export type PluginTrust = 'official' | 'verified' | 'community';

export interface CuiPluginTrustBadgeProps {
  trust?: PluginTrust;
  showLabel?: boolean;
}

export interface TrustMeta {
  icon: Component;
  labelKey: InterfaceKey;
  descriptionKey: InterfaceKey;
  class: string;
}

export const PLUGIN_TRUST_META: Record<PluginTrust, TrustMeta> = {
  official: {
    icon: OfficialIcon,
    labelKey: 'plugins.trust.official',
    descriptionKey: 'plugins.trust.official_description',
    class: 'cui-trust-official',
  },
  verified: {
    icon: VerifiedIcon,
    labelKey: 'plugins.trust.verified',
    descriptionKey: 'plugins.trust.verified_description',
    class: 'cui-trust-verified',
  },
  community: {
    icon: CommunityIcon,
    labelKey: 'plugins.trust.community',
    descriptionKey: 'plugins.trust.community_description',
    class: 'cui-trust-community',
  },
};
