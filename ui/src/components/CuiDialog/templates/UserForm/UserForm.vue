<template>
  <Form ref="formRef" class="flex flex-col gap-6" :validation-schema="schema">
    <Field
      v-slot="{ field, errors }"
      v-model.trim="userData.username"
      :value="user?.username ?? userData.username"
      name="username"
      as="div"
      class="flex flex-col field-gap"
    >
      <label for="username" class="cui-label">{{ $t('common.field.username') }}</label>
      <InputGroup>
        <InputText v-bind="field" :invalid="errors.length > 0" :loading="isLoading" type="text" />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="username" class="cui-input-error" />
      </Transition>
    </Field>

    <Field v-if="asksCurrentPassword" v-slot="{ field, errors }" v-model="currentPassword" name="currentPassword" as="div" class="flex flex-col field-gap">
      <label for="currentPassword" class="cui-label">{{ $t('account.password.current') }}</label>
      <InputGroup>
        <Password :invalid="errors.length > 0" v-bind="field" :loading="isLoading" :feedback="false" toggle-mask />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="currentPassword" class="cui-input-error" />
      </Transition>
    </Field>

    <Field v-if="ownAccount" v-slot="{ field, errors }" v-model="userData.password" name="password" as="div" class="flex flex-col field-gap">
      <label for="password" class="cui-label">{{ $t('account.password.new') }}</label>
      <InputGroup>
        <Password :invalid="errors.length > 0" v-bind="field" :loading="isLoading" :feedback="false" toggle-mask />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="password" class="cui-input-error" />
      </Transition>
    </Field>

    <Field v-if="ownAccount" v-slot="{ field, errors }" v-model="userData.passwordConfirm" name="passwordConfirm" as="div" class="flex flex-col field-gap">
      <label for="passwordConfirm" class="cui-label">{{ $t('account.password.confirm') }}</label>
      <InputGroup>
        <Password :invalid="errors.length > 0" v-bind="field" :loading="isLoading" :feedback="false" toggle-mask />
      </InputGroup>

      <Transition name="fade">
        <ErrorMessage name="passwordConfirm" class="cui-input-error" />
      </Transition>
    </Field>

    <Field v-if="!isMaster" :model-value="admin ? 'admin' : 'user'" name="role" as="div" class="flex flex-col gap-6">
      <div v-for="(grant, index) in shownGrants" :key="index" class="flex flex-col gap-6" :class="{ 'border-t border-color pt-6': index }">
        <CuiRoleSelect
          :model-value="admin ? 'admin' : grant.roleId"
          :roles="roles ?? []"
          :label="$t('account.user.role')"
          :admin="!index && (admin || hasFullAccess())"
          :disabled="accessLocked"
          @update:model-value="(roleId: string) => setRole(index, roleId)"
        />
        <CuiAccessGrant v-if="!admin" v-model="grants[index]" :roles="roles ?? []" :disabled="accessLocked" />
        <Button
          v-if="index"
          type="button"
          severity="danger"
          outlined
          class="cui-button-medium self-start"
          :label="$t('access.grant.remove')"
          :disabled="accessLocked"
          @click="grants.splice(index, 1)"
        />
      </div>

      <Button
        v-if="!admin && !accessLocked"
        type="button"
        severity="secondary"
        outlined
        class="cui-button-medium self-start"
        :label="$t('access.grant.add')"
        @click="addGrant"
      >
        <template #icon><i-mdi:plus class="w-4 h-4" /></template>
      </Button>

      <Message v-if="accessLocked" severity="secondary" variant="simple" size="small" class="cui-input-hint">{{ $t('access.message.own_locked') }}</Message>
    </Field>

    <div v-if="sharable" class="flex flex-col gap-2">
      <CuiToggleRow :label="$t('account.user.shared')" :hint="$t('account.user.shared_hint')" label-for="sharedAccount">
        <ToggleSwitch v-model="shared" input-id="sharedAccount" :loading="isLoading" />
      </CuiToggleRow>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { isEqual } from '@camera.ui/common/utils';
import { validationError } from '@shared/types';
import { ErrorMessage, Field, Form } from 'vee-validate';

import { RolesQuery } from '@/api/routes/roles.js';
import { UsersQuery } from '@/api/routes/users.js';
import { isHaIngress, isProxySignIn } from '@/common/base.js';
import { userCreateSchema, userPatchSchema } from '@/schemas/users.schema.js';

import type { AccessGrant } from '@shared/types';
import type { CustomDialogComponent, DialogRefProps } from '@/composables/useCuiDialog.js';
import type { CreateUserInput, PatchUserInput } from '@/schemas/users.schema.js';
import type { UserFormProps } from './types.js';

const usersQuery = new UsersQuery();

const props = defineProps<UserFormProps>();

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();
const dialogRefProps = inject<DialogRefProps>('dialogRefProps')!;

const authStore = useAuthStore();

const { mutateAsync: addUser, isPending: addLoading } = usersQuery.createUserQuery();
const { mutateAsync: patchUser, isPending: patchLoading } = usersQuery.patchUserQuery();
const { data: roles } = new RolesQuery().getRolesQuery();

const NEW_GRANT: AccessGrant = { roleId: 'user', scope: 'all', overrides: {} };

const ownAccount = !!props.user && props.user._id === authStore.user?._id;
// behind Home Assistant or a proxy the account never typed a password
const asksCurrentPassword = ownAccount && !isHaIngress() && !isProxySignIn();
const patchSchema = asksCurrentPassword
  ? userPatchSchema.refine((data) => (!data.password && (!data.username || data.username === props.user?.username)) || !!data.currentPassword, {
      ...validationError('required'),
      path: ['currentPassword'],
    })
  : userPatchSchema;
const schema = props.user ? patchSchema : userCreateSchema;
const isMaster = props.user?.role === 'master';
const accessLocked = ownAccount && !hasFullAccess();
// a server before 2.7 does not know it
const extended = authStore.user?.shared !== undefined;
const savedGrants = props.user?.access?.length ? props.user.access : [NEW_GRANT];

const { user } = toRefs(props);
const formRef = useTemplateRef<InstanceType<typeof Form>>('formRef');
const userData = ref<Partial<CreateUserInput | PatchUserInput>>({});
const currentPassword = ref('');
const admin = ref(props.user?.role === 'admin');
const shared = ref(!!props.user?.shared);
const grants = ref<AccessGrant[]>(structuredClone(toRaw(savedGrants)));

const shownGrants = computed(() => (admin.value ? grants.value.slice(0, 1) : grants.value));
const reachesNothing = computed(() => !admin.value && grants.value.some(({ scope }) => scope !== 'all' && !scope.rooms.length && !scope.cameras.length));
const sharable = computed(() => extended && !ownAccount && !isMaster && !admin.value);
const isLoading = computed(() => Boolean(dialogRefProps.loading?.value || addLoading.value || patchLoading.value));

function setRole(index: number, roleId: string) {
  if (!index) admin.value = roleId === 'admin';
  if (roleId !== 'admin') grants.value[index] = { ...grants.value[index], roleId, overrides: {} };
}

function addGrant() {
  grants.value.push({ ...NEW_GRANT, scope: { rooms: [], cameras: [] } });
}

async function onConfirm(): Promise<void | null> {
  const result = await formRef.value?.validate();

  if (!result?.valid || reachesNothing.value) {
    log.error('Validation failed', result);
    toast.add({ severity: 'error', detail: t('common.message.validation_failed'), life: 3000 });
    return null;
  }

  const role = admin.value ? 'admin' : 'user';
  const access = grants.value;
  const extras = { ...(sharable.value && shared.value !== !!user.value?.shared && { shared: shared.value }) };

  if (user.value) {
    await patchUser({
      username: user.value.username,
      userData: {
        ...userData.value,
        ...(currentPassword.value && { currentPassword: currentPassword.value }),
        ...(!isMaster && role !== user.value.role && { role }),
        ...(!isMaster && !admin.value && !isEqual(access, savedGrants) && { access }),
        ...extras,
      },
    });
  } else {
    const created = await addUser({ userData: { ...userData.value, role, ...(!admin.value && { access }), ...extras } as CreateUserInput });
    if (created.startPassword) props.onStartPassword?.(created, created.startPassword);
  }
}

defineExpose<CustomDialogComponent>({
  isLoading,
  onConfirm,
});
</script>

<style scoped></style>
