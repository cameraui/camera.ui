<template>
  <div class="flex flex-col gap-6 w-full">
    <div class="flex flex-col field-gap">
      <label for="apiTokenName" class="cui-label">{{ $t('common.field.name') }}</label>
      <InputText id="apiTokenName" v-model="name" class="w-full" :placeholder="$t('account.token.name_placeholder')" autofocus :invalid="isDuplicate" />
      <Message v-if="isDuplicate" severity="error" variant="simple" size="small" class="cui-input-hint">{{ $t('account.token.name_taken') }}</Message>
    </div>

    <div class="flex flex-col field-gap">
      <label for="apiTokenAccess" class="cui-label">{{ $t('access.token.title') }}</label>
      <Select v-model="limited" input-id="apiTokenAccess" :options="accessOptions" option-label="label" option-value="value" fluid />
      <Message severity="secondary" variant="simple" size="small" class="cui-input-hint">{{
        $t(limited ? 'access.token.limited_hint' : 'access.token.own_hint')
      }}</Message>
    </div>

    <template v-if="limited">
      <CuiAccessScope v-model="limit.scope" />
      <CuiAccessRights v-model="limit.rights" :partial="limit.scope !== 'all'" />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { ScopedRights } from '@shared/types';
import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { CreateApiTokenProps, NewApiToken } from './types.js';

const props = defineProps<CreateApiTokenProps>();

const { t } = useI18n();

const name = ref('');
const limited = ref(false);
const limit = ref<ScopedRights>({ rights: { live: 'read' }, scope: 'all' });

const accessOptions = computed(() => [
  { value: false, label: t('access.token.own') },
  { value: true, label: t('access.token.limited') },
]);

const isDuplicate = computed(() => props.existingNames.includes(name.value.trim()));

const reachesNothing = computed(() => {
  const { rights, scope } = limit.value;
  return limited.value && (!Object.keys(rights).length || (scope !== 'all' && !scope.rooms.length && !scope.cameras.length));
});

defineExpose<CustomDialogComponent>({
  onConfirm: async (): Promise<NewApiToken | null> => {
    const trimmed = name.value.trim();
    if (!trimmed || isDuplicate.value || reachesNothing.value) return null;
    return { name: trimmed, ...(limited.value && { limit: toRaw(limit.value) }) };
  },
});
</script>
