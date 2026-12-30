import { EDITABLE_KEY } from '@/components/CuiEditGate/types.js';

import type { ComputedRef } from 'vue';

export function useEditable(): ComputedRef<boolean> {
  return inject(
    EDITABLE_KEY,
    computed(() => true),
  );
}
