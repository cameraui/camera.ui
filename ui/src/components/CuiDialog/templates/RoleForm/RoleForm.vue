<template>
  <div class="flex flex-col gap-6">
    <div v-if="!readOnly" class="flex flex-col field-gap">
      <label for="roleName" class="cui-label">{{ $t('common.field.name') }}</label>
      <InputText id="roleName" v-model="name" :invalid="nameTaken" :maxlength="ROLE_NAME_LENGTH" fluid />
      <Message v-if="nameTaken" severity="error" variant="simple" size="small" class="cui-input-hint">{{ $t('access.roles.name_taken') }}</Message>
    </div>

    <Message v-if="role.id && role.users && !readOnly" severity="info" size="small" :closable="false">
      {{ $t('access.roles.change_hint', { count: role.users }) }}
    </Message>

    <CuiAccessRights v-model="rights" :disabled="readOnly" />
  </div>
</template>

<script setup lang="ts">
import { RolesQuery } from '@/api/routes/roles.js';
import { ROLE_NAME_LENGTH } from '@/common/accessRights.js';

import type { CustomDialogComponent } from '@/composables/useCuiDialog.js';
import type { RoleFormProps } from './types.js';

const props = defineProps<RoleFormProps>();

const { mutateAsync: saveRole, isPending } = new RolesQuery().saveRoleQuery();

const name = ref(props.role.name);
const rights = ref({ ...props.role.rights });

const nameTaken = computed(() => props.takenNames.includes(name.value.trim()));

async function onConfirm(): Promise<void | null> {
  if (!name.value.trim() || nameTaken.value) return null;
  await saveRole({ id: props.role.id, role: { name: name.value.trim(), rights: rights.value } });
}

defineExpose<CustomDialogComponent>({
  isLoading: isPending,
  onConfirm,
});
</script>
