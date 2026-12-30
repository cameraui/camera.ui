<template>
  <div class="flex flex-col gap-6">
    <CuiAccessScope v-model="scope" :disabled="disabled" />

    <div class="flex flex-col gap-4">
      <button type="button" class="cui-press-dim flex items-center gap-2 text-left cursor-pointer" :aria-expanded="open" @click="open = !open">
        <i-mdi:chevron-right class="w-5 h-5 shrink-0 transition-transform" :class="{ 'rotate-90': open }" />
        <span class="cui-label mb-0!">{{ $t('access.right.title') }}</span>
        <Tag v-if="changes" severity="info" :value="$t('access.right.changed_count', { count: changes })" class="text-[10px]" />
      </button>
      <CuiAccessRights v-if="open && role" v-model="rights" :role="role.rights" :partial="scope !== 'all'" :disabled="disabled" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { overridesOf, rightsOfGrant } from '@/common/accessRights.js';

import type { AccessGrant } from '@shared/types';
import type { CuiAccessGrantProps } from './types.js';

const props = defineProps<CuiAccessGrantProps>();

const grant = defineModel<AccessGrant>({ required: true });

const open = ref(false);

const role = computed(() => props.roles.find(({ id }) => id === grant.value.roleId));
const changes = computed(() => Object.keys(grant.value.overrides).length);

const scope = computed({
  get: () => grant.value.scope,
  set: (value) => (grant.value = { ...grant.value, scope: value }),
});

const rights = computed({
  get: () => rightsOfGrant(grant.value, role.value?.rights ?? {}),
  set: (value) => (grant.value = { ...grant.value, overrides: overridesOf(role.value?.rights ?? {}, value) }),
});
</script>
