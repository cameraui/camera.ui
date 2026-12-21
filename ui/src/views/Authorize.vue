<template>
  <CuiScreen brand center :loading="loading" :subtitle="$t('views.authorize.title')">
    <Message v-if="problem" severity="warn" size="small">{{ problem }}</Message>

    <Message v-else-if="finished" severity="secondary" size="small">
      {{ finished === 'allowed' ? $t('views.authorize.done') : $t('views.authorize.denied') }}
    </Message>

    <div v-else-if="request" class="flex flex-col gap-6">
      <div class="flex flex-col items-center text-center gap-1">
        <span class="text-lg font-semibold break-words max-w-full">{{ appName }}</span>
        <span class="text-sm text-muted">{{ $t('views.authorize.wants_access', { user: user?.username }) }}</span>
      </div>

      <div class="flex flex-col gap-4 text-sm">
        <div class="flex items-start gap-3">
          <i-mdi:tools class="w-5 h-5 shrink-0 text-muted" />
          <span>{{ request.writes ? $t('views.authorize.tools_write') : $t('views.authorize.tools_read') }}</span>
        </div>
        <div class="flex items-start gap-3">
          <i-mdi:arrow-right-circle-outline class="w-5 h-5 shrink-0 text-muted" />
          <div class="flex flex-col gap-0.5 min-w-0">
            <span>{{ request.redirect.local ? $t('views.authorize.redirect_local') : $t('views.authorize.redirect_web') }}</span>
            <span class="font-mono font-semibold break-all">{{ request.redirect.host }}</span>
          </div>
        </div>
      </div>

      <Message severity="secondary" size="small">{{ $t('views.authorize.hint') }}</Message>
    </div>

    <template v-if="request && !problem && !finished" #footer>
      <Button
        class="text-white font-semibold cui-button-large"
        :loading="answering === 'allow'"
        :disabled="answering !== null"
        :label="$t('views.authorize.allow')"
        fluid
        @click="onAnswer(true)"
      />
      <Button
        severity="secondary"
        class="cui-button-large"
        :loading="answering === 'deny'"
        :disabled="answering !== null"
        :label="$t('views.authorize.deny')"
        fluid
        @click="onAnswer(false)"
      />
    </template>
  </CuiScreen>
</template>

<script setup lang="ts">
import { isAxiosError } from '@/api/errors.js';
import { answerConsentRequestFn, getConsentRequestFn } from '@/api/routes/auth.js';
import { extractErrorMessage, isNavigableRedirect } from '@/common/utils.js';

import type { OAuthConsentRequest } from '@shared/types';

const route = useRoute();
const { t } = useI18n();

const authStore = useAuthStore();
const { user } = storeToRefs(authStore);

const request = ref<OAuthConsentRequest | null>(null);
const loading = ref(true);
const problem = ref<string | null>(null);
const answering = ref<'allow' | 'deny' | null>(null);
const finished = ref<'allowed' | 'denied' | null>(null);

const requestId = computed(() => (typeof route.query.request === 'string' ? route.query.request : ''));
const appName = computed(() => request.value?.client_name || t('views.authorize.unnamed'));

function problemText(error: unknown): string {
  if (error === 'unknown_client') return t('views.authorize.unknown_client');
  if (error === 'invalid_redirect') return t('views.authorize.invalid_redirect');
  if (error === 'mcp_disabled') return t('views.authorize.mcp_disabled');
  if (error === 'invalid_request') return t('views.authorize.invalid_request');
  if (error === 'busy') return t('views.authorize.busy');
  return t('views.authorize.expired');
}

async function load(): Promise<void> {
  if (route.query.error !== undefined || !requestId.value) {
    problem.value = problemText(route.query.error);
    loading.value = false;
    return;
  }

  try {
    request.value = await getConsentRequestFn(requestId.value);
  } catch {
    problem.value = problemText(undefined);
  } finally {
    loading.value = false;
  }
}

async function onAnswer(approve: boolean): Promise<void> {
  answering.value = approve ? 'allow' : 'deny';
  try {
    const redirect = await answerConsentRequestFn({ id: requestId.value, approve });
    if (!isNavigableRedirect(redirect)) {
      problem.value = problemText(undefined);
      return;
    }
    finished.value = approve ? 'allowed' : 'denied';
    window.location.assign(redirect);
  } catch (error) {
    problem.value = isAxiosError(error) && error.response?.status === 404 ? problemText(undefined) : extractErrorMessage(error);
  } finally {
    answering.value = null;
  }
}

onMounted(load);
</script>
