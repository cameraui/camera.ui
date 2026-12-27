<template>
  <div class="h-full flex flex-col">
    <div class="border-color-bottom draggable-region">
      <div class="max-w-3xl mx-auto flex items-center justify-between px-4 py-3">
        <div class="flex items-center gap-2">
          <InlineSvg :src="getImageUrl('logo_animated.svg')" width="20px" height="22px" title="camera.ui" aria-label="camera.ui" />
          <span class="font-semibold">camera.ui</span>
        </div>
        <Button class="cui-button-small non-draggable-region" severity="secondary" variant="text" :label="$t('common.action.logout')" @click="clickLogout" />
      </div>
    </div>

    <div class="flex-1 overflow-auto">
      <div class="max-w-3xl mx-auto px-4 py-6 flex flex-col gap-6">
        <div class="flex items-center w-full">
          <template v-for="(step, idx) in steps" :key="step">
            <div class="flex flex-col items-center gap-2 flex-shrink-0">
              <div class="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold transition-all duration-200" :class="stepCircleClass(idx)">
                <i-tabler:check v-if="idx < currentCategoryIndex" class="w-4 h-4" />
                <span v-else>{{ idx + 1 }}</span>
              </div>
              <span class="text-xs font-medium hidden sm:block whitespace-nowrap" :class="idx <= currentCategoryIndex ? 'text-color' : 'text-muted'">
                {{ $t(STEP_TITLES[step]) }}
              </span>
            </div>
            <div
              v-if="idx < steps.length - 1"
              class="flex-1 h-px mx-2 sm:mx-3 transition-colors duration-200"
              :class="idx < currentCategoryIndex ? 'bg-primary-500' : 'bg-[var(--border-color)]'"
            />
          </template>
        </div>

        <Tabs :value="currentStep" lazy>
          <TabPanels class="!p-0 !bg-transparent">
            <TabPanel value="welcome">
              <Card class="cui-card">
                <template #content>
                  <div class="flex flex-col items-center gap-6 py-6">
                    <span class="text-muted">{{ $t('first_steps.step.welcome') }}</span>

                    <div class="flex flex-row items-center justify-center gap-2">
                      <InlineSvg :src="getImageUrl('logo_animated.svg')" width="26px" height="32px" title="camera.ui" aria-label="camera.ui" />
                      <span class="text-4xl">camera.ui</span>
                    </div>

                    <p class="max-w-[375px] text-center text-muted">{{ $t('first_steps.page.description') }}</p>

                    <div v-if="isMaster" class="flex flex-col items-center gap-6 w-full">
                      <p class="text-center text-muted max-w-[375px]">{{ $t('first_steps.page.start_description') }}</p>

                      <div class="flex flex-col gap-2 w-full max-w-[375px]">
                        <Button class="w-full cui-button-medium" :loading="isLoading" :label="$t('first_steps.page.new_installation')" @click="nextStep" />
                        <Button
                          class="w-full cui-button-medium"
                          severity="secondary"
                          :loading="isLoading"
                          :label="$t('first_steps.page.restore_backup')"
                          @click="triggerFileInput"
                        />
                        <Button
                          class="w-full cui-button-medium"
                          severity="secondary"
                          :loading="isLoading"
                          :label="$t('first_steps.page.move_server')"
                          @click="showMoveForm = !showMoveForm"
                        />
                      </div>

                      <CuiMoveCodeForm v-if="showMoveForm" class="max-w-[375px]" />

                      <input ref="backupFileInputRef" type="file" accept=".cuibackup, application/gzip, .tar, .tar.gz" class="hidden" @change="handleBackupFileSelect" />

                      <Message v-if="restoreError" severity="error" variant="simple" size="small" class="max-w-[375px] text-center select-text">
                        {{ restoreError }}
                      </Message>
                    </div>

                    <Button v-else class="cui-button-medium" :loading="isLoading" :label="$t('first_steps.page.start')" @click="nextStep" />
                  </div>
                </template>
              </Card>
            </TabPanel>

            <TabPanel value="appearance">
              <SettingsAppearance compact />
            </TabPanel>

            <TabPanel value="account">
              <SettingsAccount ref="accountFormRef" firststeps />
            </TabPanel>

            <TabPanel value="plugins">
              <SetupPlugins v-if="setup" v-model="pluginChoice" :setup />
            </TabPanel>

            <TabPanel value="finish">
              <Card class="cui-card">
                <template #content>
                  <div class="flex flex-col items-center gap-6 py-8">
                    <InlineSvg :src="getImageUrl('logo_animated.svg')" width="78px" height="84px" title="camera.ui" aria-label="camera.ui" />
                    <p class="text-center text-muted max-w-[375px]">{{ $t('first_steps.page.finished') }}</p>
                    <p v-if="chosenPlugins.length" class="text-center text-sm text-muted max-w-[375px]">
                      {{ $t('first_steps.page.finished_plugins', { count: chosenPlugins.length }) }}
                    </p>
                  </div>
                </template>
              </Card>
            </TabPanel>
          </TabPanels>
        </Tabs>

        <div class="flex items-center justify-between gap-2">
          <Button v-if="currentCategoryIndex > 0" class="cui-button-medium" severity="secondary" :label="$t('common.action.back')" @click="previousStep" />
          <span v-else />

          <div v-if="currentCategoryIndex > 0 && currentCategoryIndex < steps.length - 1" class="flex gap-2">
            <Button
              v-if="currentStep === 'plugins'"
              class="cui-button-medium"
              severity="secondary"
              variant="text"
              :label="$t('common.action.skip')"
              @click="leavePlugins(true)"
            />
            <Button class="cui-button-medium" :label="$t('common.action.next')" @click="currentStep === 'plugins' ? leavePlugins(false) : nextStep()" />
          </div>
          <Button
            v-else-if="currentCategoryIndex === steps.length - 1"
            class="cui-button-medium"
            :loading="isLoading"
            :label="$t('first_steps.page.enjoy')"
            @click="onFormSubmit"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import InlineSvg from 'vue-inline-svg';

import { getPluginsSetupFn } from '@/api/routes/plugins.js';
import { MOTION_PLUGIN } from '@/common/setupPlugins.js';
import { deepToRaw, getImageUrl } from '@/common/utils.js';
import SettingsAccount from '@/subviews/SettingsAccount.vue';
import SettingsAppearance from '@/subviews/SettingsAppearance.vue';
import SetupPlugins from '@/subviews/SetupPlugins.vue';

import type { PatchUserInput } from '@/schemas/users.schema.js';
import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { PluginsSetup, SetupPlugin } from '@shared/types';
import type { Form } from 'vee-validate';

type Step = 'welcome' | 'appearance' | 'account' | 'plugins' | 'finish';

const STEP_TITLES: Record<Step, InterfaceKey> = {
  welcome: 'first_steps.step.welcome',
  appearance: 'navigation.page.appearance',
  account: 'common.noun.account',
  plugins: 'common.noun.plugins',
  finish: 'first_steps.step.finish',
};

const log = useLogger();
const toast = useCuiToast();
const { t } = useI18n();

const authStore = useAuthStore();
const { loginLoading } = storeToRefs(authStore);

const accountFormRef = useTemplateRef<InstanceType<typeof SettingsAccount>>('accountFormRef');
const backupFileInputRef = useTemplateRef('backupFileInputRef');
const file = shallowRef<File>();
const showMoveForm = ref(false);

const backupRestore = useBackupRestore();
const restoreError = backupRestore.lastError;
const currentCategoryIndex = ref(0);
const lastFormValues = ref<Record<string, any>>();
const setup = shallowRef<PluginsSetup>();
const pluginChoice = ref<SetupPlugin[]>([]);
const pluginsSkipped = ref(false);

const isLoading = computed(() => loginLoading.value);
const isMaster = computed(() => hasPermission(undefined, 'master'));
const steps = computed<Step[]>(() => ['welcome', 'appearance', 'account', ...(setup.value?.available ? (['plugins'] as const) : []), 'finish']);
const currentStep = computed(() => steps.value[currentCategoryIndex.value]);
const chosenPlugins = computed(() => (setup.value?.available && !pluginsSkipped.value ? pluginChoice.value.map((plugin) => plugin.pluginName) : []));
const formRef = computed<InstanceType<typeof Form>>(() => accountFormRef.value?.formRef as any);

function stepCircleClass(idx: number): string {
  if (idx < currentCategoryIndex.value) return 'bg-primary-500 text-white';
  if (idx === currentCategoryIndex.value) return 'bg-primary-500 text-white ring-4 ring-primary-500/20';
  return 'border border-color text-muted';
}

async function nextStep() {
  if (currentCategoryIndex.value < steps.value.length - 1) {
    if (currentStep.value === 'account') {
      const values = formRef.value?.getValues();

      if (values) {
        if (!values.password || !values.passwordConfirm) {
          formRef.value?.setFieldError('password', t('common.validation.required'));
          formRef.value?.setFieldError('passwordConfirm', t('common.validation.required'));
          return;
        }

        if (!values.username) {
          formRef.value?.setFieldError('username', t('common.validation.required'));
          return;
        }
      }

      const result = await formRef.value?.validate();
      if (result?.valid) {
        lastFormValues.value = deepToRaw(values);
        currentCategoryIndex.value++;
      } else if (!result?.valid) {
        log.error('Validation failed', result);
        toast.add({ severity: 'error', detail: t('common.message.validation_failed'), life: 3000 });
      }
    } else {
      currentCategoryIndex.value++;
    }
  }
}

function leavePlugins(skip: boolean) {
  pluginsSkipped.value = skip;
  nextStep();
}

function previousStep() {
  if (currentCategoryIndex.value > 0) {
    currentCategoryIndex.value--;
  }
}

async function clickLogout(): Promise<void> {
  try {
    await authStore.logout();
  } catch (error: any) {
    log.error(error.response?.data?.message ?? error.message ?? error);
  }
}

function triggerFileInput() {
  backupFileInputRef.value?.click();
}

function handleBackupFileSelect(event: Event) {
  const fileInput = event.target as HTMLInputElement;
  const selected = fileInput.files?.[0];
  fileInput.value = '';
  if (selected) backupRestore.upload(selected);
}

async function onFormSubmit(): Promise<void> {
  if (!lastFormValues.value) {
    toast.add({ severity: 'error', detail: t('common.message.validation_failed'), life: 3000 });
    return;
  }

  let formData: FormData | undefined;
  const form = deepToRaw(lastFormValues.value) as PatchUserInput;

  form.firstLogin = false;
  delete form.upload;
  if (chosenPlugins.value.length) form.setupPlugins = chosenPlugins.value;

  try {
    if (file.value) {
      formData = new FormData();
      formData.append('upload', file.value);
    }

    await authStore.updateUser(form, formData);

    authStore.logout();
  } catch {
    // ignore
  }
}

onMounted(async () => {
  if (!isMaster.value) return;

  const result = await getPluginsSetupFn().catch(() => undefined);
  if (!result) return;

  pluginChoice.value = [MOTION_PLUGIN, result.objectPlugin];
  setup.value = result;
});

watchEffect(() => {
  if (currentStep.value === 'account') {
    lastFormValues.value = undefined;
  }
});
</script>
