import { PrimeVueResolver } from '@openvue/auto-import-resolver';
import { resolve } from 'node:path';

import type { ComponentResolver } from 'unplugin-vue-components/types';

const COMPONENTS = resolve(import.meta.dirname, '..', 'src', 'components');

const OWN_COMPONENTS: Record<string, string> = {
  Button: resolve(COMPONENTS, 'CuiButton', 'CuiButton'),
  TabList: resolve(COMPONENTS, 'CuiTabList', 'CuiTabList'),
};

export function openvueResolvers(): ComponentResolver[] {
  return PrimeVueResolver().map((resolver) => {
    if (typeof resolver === 'function') return resolver;
    if (resolver.type === 'directive') {
      // v-tooltip resolves at runtime to the directive the app registers
      return { ...resolver, resolve: (name: string) => (name === 'Tooltip' ? undefined : resolver.resolve(name)) };
    }
    return { ...resolver, resolve: (name: string) => (OWN_COMPONENTS[name] ? { from: OWN_COMPONENTS[name] } : resolver.resolve(name)) };
  });
}
