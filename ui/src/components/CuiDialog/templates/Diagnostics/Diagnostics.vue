<template>
  <div class="flex flex-col gap-6">
    <div class="flex items-center gap-3 min-h-10">
      <ProgressSpinner v-if="running" class="w-6 h-6 m-0 shrink-0" stroke-width="5" />
      <component :is="summaryIcon.icon" v-else class="w-6 h-6 shrink-0" :class="summaryIcon.color" />
      <span class="text-base font-semibold text-color min-w-0">{{ summary }}</span>
      <Button
        v-if="status?.text"
        severity="secondary"
        class="cui-button-medium ml-auto shrink-0"
        :label="$t('components.form.button.download')"
        @click="downloadReport"
      />
    </div>

    <div v-if="serverGroups.length" class="flex flex-col gap-2">
      <span class="section-chip">{{ $t('components.diagnostics.server') }}</span>
      <Accordion v-model:value="opened" multiple>
        <AccordionPanel v-for="group in serverGroups" :key="group.id" :value="group.id" :disabled="group.running">
          <AccordionHeader class="px-0">
            <span class="flex items-center gap-3 w-full pr-3">
              <span class="text-color font-normal flex-1 min-w-0">{{ group.title }}</span>
              <DiagnosticsBadge :group="group" />
            </span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: 'px-0' } }">
            <DiagnosticsSteps :steps="group.steps" />
          </AccordionContent>
        </AccordionPanel>
      </Accordion>
    </div>

    <div class="flex flex-col gap-2">
      <span class="section-chip">{{ $t('components.diagnostics.this_device') }}</span>
      <Accordion v-model:value="opened" multiple>
        <AccordionPanel value="device">
          <AccordionHeader class="px-0">
            <span class="flex items-center gap-3 w-full pr-3">
              <span class="text-color font-normal flex-1 min-w-0">{{ deviceGroup.title }}</span>
              <DiagnosticsBadge :group="deviceGroup" />
            </span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: 'px-0' } }">
            <div class="flex flex-col gap-5">
              <span class="text-sm text-color">{{ $t('components.diagnostics.device.info') }}</span>
              <Button
                severity="secondary"
                class="cui-button-medium self-start"
                :label="$t('components.diagnostics.device.start')"
                :loading="deviceRunning"
                @click="runDeviceCheck"
              />
              <DiagnosticsSteps v-if="deviceGroup.steps.length" :steps="deviceGroup.steps" />
            </div>
          </AccordionContent>
        </AccordionPanel>

        <AccordionPanel v-if="cameraOptions.length" value="live">
          <AccordionHeader class="px-0">
            <span class="flex items-center gap-3 w-full pr-3">
              <span class="text-color font-normal flex-1 min-w-0">{{ liveGroup.title }}</span>
              <DiagnosticsBadge :group="liveGroup" />
            </span>
          </AccordionHeader>
          <AccordionContent :pt="{ content: { class: 'px-0' } }">
            <div class="flex flex-col gap-5">
              <span class="text-sm text-color">{{ $t('components.diagnostics.live.info') }}</span>
              <div class="flex flex-col sm:flex-row gap-3">
                <Select
                  v-model="liveCamera"
                  class="flex-1 min-w-0"
                  :options="cameraOptions"
                  option-label="name"
                  :placeholder="$t('components.diagnostics.live.camera')"
                  :disabled="liveRunning"
                />
                <Button
                  severity="secondary"
                  class="cui-button-medium shrink-0"
                  :label="$t('components.diagnostics.live.start')"
                  :loading="liveRunning"
                  :disabled="!liveCamera"
                  @click="runLiveTest"
                />
              </div>
              <DiagnosticsSteps v-if="liveGroup.steps.length" :steps="liveGroup.steps" />
            </div>
          </AccordionContent>
        </AccordionPanel>
      </Accordion>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useLiveViewTest } from '@camera.ui/browser';
import { sleep } from '@camera.ui/common/utils';
import IconAlert from '~icons/mdi/alert';
import IconCheck from '~icons/mdi/check-circle';
import IconError from '~icons/mdi/close-circle';

import { CamerasQuery } from '@/api/routes/cameras.js';
import { getDiagnostics, startDiagnostics } from '@/api/routes/server.js';
import { copyToClipboard } from '@/common/utils.js';
import { checkDevice } from '@/utils/deviceCheck.js';
import DiagnosticsBadge from './DiagnosticsBadge.vue';
import DiagnosticsSteps from './DiagnosticsSteps.vue';

import type { LiveViewTestResult, LiveViewVerdict } from '@camera.ui/browser';
import type { CheckStatus, DiagnosticCheck, DiagnosticStatus, LanguageAbbreviations } from '@shared/types';
import type { DeviceCheck } from '@/utils/deviceCheck.js';
import type { DiagnosticGroup } from './types.js';

interface LiveCamera {
  name: string;
  source: string;
}

const NO_ROUTE_TRIED = new Set<LiveViewVerdict>(['no_signaling', 'no_source', 'no_codec']);
const POLL_MS = 1000;

const camerasQuery = new CamerasQuery();

const log = useLogger();
const toast = useCuiToast();
const { t, locale } = useI18n();
const { download } = useFileDownload();
const { test: testLiveView } = useLiveViewTest();

const { data: cameras } = camerasQuery.getCamerasQuery({ page: 1, pageSize: -1 });

const status = shallowRef<DiagnosticStatus>();
const failed = ref(false);
const opened = ref<string[]>([]);
const autoOpened = new Set<string>();
const liveCamera = shallowRef<LiveCamera>();
const liveResult = shallowRef<LiveViewTestResult>();
const liveRunning = ref(false);
const deviceResult = shallowRef<DeviceCheck[]>([]);
const deviceRunning = ref(false);

let closed = false;

const report = computed(() => status.value?.report);
const running = computed(() => !failed.value && !status.value?.text);

const cameraOptions = computed<LiveCamera[]>(() =>
  (cameras.value?.result ?? []).flatMap((camera) => {
    const source = camera.disabled ? undefined : camera.sources.find(({ role }) => role !== 'snapshot');
    return source ? [{ name: camera.name, source: source.name }] : [];
  }),
);

const serverGroups = computed<DiagnosticGroup[]>(() =>
  (report.value?.sections ?? []).map(({ id, title, checks, pending }) => ({ id, title, running: pending && !failed.value, steps: checks.map(toStep) })),
);

const deviceGroup = computed<DiagnosticGroup>(() => ({
  id: 'device',
  title: t('components.diagnostics.device.title'),
  running: deviceRunning.value,
  steps: deviceTexts(deviceResult.value).map(toStep),
}));

const liveGroup = computed<DiagnosticGroup>(() => ({
  id: 'live',
  title: t('components.diagnostics.live.title'),
  running: liveRunning.value,
  steps: liveResult.value
    ? [
        {
          status: liveStatus(liveResult.value),
          label: t(`components.diagnostics.live.verdict_${liveResult.value.verdict}`),
          lines: liveDetails(liveResult.value),
          hint: liveHint(liveResult.value),
        },
      ]
    : [],
}));

const summary = computed(() => {
  if (failed.value) return t('components.diagnostics.failed');
  if (running.value) {
    const done = serverGroups.value.filter((group) => !group.running).length;
    return t('components.diagnostics.running', { done, total: serverGroups.value.length });
  }
  const { errors = 0, warnings = 0 } = report.value ?? {};
  const found = [
    ...(errors ? [t('components.diagnostics.badge_errors', { count: errors }, errors)] : []),
    ...(warnings ? [t('components.diagnostics.badge_warnings', { count: warnings }, warnings)] : []),
  ];
  return found.length ? found.join(', ') : t('components.diagnostics.no_problems');
});

const summaryIcon = computed(() => {
  if (failed.value || report.value?.errors) return { icon: IconError, color: 'text-red-500' };
  return report.value?.warnings ? { icon: IconAlert, color: 'text-yellow-500' } : { icon: IconCheck, color: 'text-green-500' };
});

function toStep(check: DiagnosticCheck): DiagnosticGroup['steps'][number] {
  return { status: check.status, label: checkLabel(check), lines: check.value ? [check.value] : [], hint: check.hint };
}

function checkLabel(check: DiagnosticCheck): string {
  return check.name ? `${check.name} (${check.label})` : check.label;
}

async function run(): Promise<void> {
  const language = locale.value as LanguageAbbreviations;
  try {
    status.value = await startDiagnostics(language);
    while (status.value.running && !closed) {
      await sleep(POLL_MS);
      status.value = await getDiagnostics(language);
    }
    failed.value = !status.value.text;
  } catch (error) {
    log.error('Diagnostics failed:', error);
    failed.value = true;
  }
}

async function runLiveTest(): Promise<void> {
  if (!liveCamera.value) return;
  liveRunning.value = true;
  liveResult.value = undefined;
  try {
    liveResult.value = await testLiveView(liveCamera.value.name, liveCamera.value.source);
  } catch (error) {
    log.error('Live view test failed:', error);
    liveResult.value = { verdict: 'no_signaling', viewer: [], server: [] };
  } finally {
    liveRunning.value = false;
  }
}

async function runDeviceCheck(): Promise<void> {
  deviceRunning.value = true;
  try {
    deviceResult.value = await checkDevice();
  } catch (error) {
    log.error('Device check failed:', error);
  } finally {
    deviceRunning.value = false;
  }
}

function deviceTexts(checks: DeviceCheck[], language = locale.value): DiagnosticCheck[] {
  const text = (key: string, params: Record<string, string> = {}) => t(`components.diagnostics.device.${key}`, params, { locale: language });
  return checks.map(({ id, status, value, params, hint }) => ({ label: text(id), status, value: text(value, params), hint: hint && text(hint) }));
}

function liveStatus({ verdict }: LiveViewTestResult): CheckStatus {
  if (verdict === 'ok') return 'ok';
  return verdict === 'tcp_only' ? 'warning' : 'error';
}

function liveDetails(result: LiveViewTestResult, language = locale.value): string[] {
  if (NO_ROUTE_TRIED.has(result.verdict)) return [];

  const text = (key: string, params: Record<string, unknown> = {}) => t(`components.diagnostics.live.${key}`, params, { locale: language });
  const kinds = (list: LiveViewTestResult['viewer']) => (list.length ? list.map((kind) => text(`kind_${kind}`)).join(', ') : text('kind_none'));

  const lines = [text('viewer', { kinds: kinds(result.viewer) }), text('server', { kinds: kinds(result.server) })];
  const route = [result.route && text(`kind_${result.route}`), result.protocol?.toUpperCase()].filter(Boolean).join(', ');
  if (route) lines.push(text('route', { route }));
  if (result.connectMs !== undefined) lines.push(text('connected', { ms: result.connectMs }));
  if (result.pictureMs !== undefined) lines.push(text('picture', { ms: result.pictureMs, codec: result.codec ?? '?', loss: result.lossPercent ?? 0 }));
  return lines;
}

function liveHint(result: LiveViewTestResult, language = locale.value): string | undefined {
  let key: string = result.verdict;
  if (key === 'ok') return undefined;
  if (key === 'no_route' && !result.server.length) key = 'no_address';
  else if (key === 'no_route' && result.server.includes('relay')) key = 'blocked';
  return t(`components.diagnostics.live.hint_${key}`, {}, { locale: language });
}

function shareText(): string {
  const parts = [status.value?.text ?? ''];

  if (deviceResult.value.length) {
    const lines = deviceTexts(deviceResult.value, 'en').flatMap(({ label, status, value, hint }) => [`[${status}] ${label}: ${value}`, ...(hint ? [`> ${hint}`] : [])]);
    parts.push(shareSection('device', [...lines, navigator.userAgent]));
  }

  const result = liveResult.value;
  if (result) {
    const hint = liveHint(result, 'en');
    const verdict = t(`components.diagnostics.live.verdict_${result.verdict}`, {}, { locale: 'en' });
    parts.push(shareSection('live', [verdict, ...liveDetails(result, 'en'), navigator.userAgent, ...(hint ? [`> ${hint}`] : [])]));
  }
  return parts.join('\n');
}

function shareSection(area: 'device' | 'live', lines: string[]): string {
  const text = (key: string) => t(`components.diagnostics.${key}`, {}, { locale: 'en' });
  return `${text('this_device')}: ${text(`${area}.title`)}\n${lines.map((line) => `  ${line}`).join('\n')}\n`;
}

async function downloadReport(): Promise<void> {
  await download({ filename: 'camera.ui-diagnostics.txt', blob: new Blob([shareText()], { type: 'text/plain' }), mimeType: 'text/plain' });
}

async function onConfirm(): Promise<null> {
  const copied = await copyToClipboard(shareText());
  toast.add({
    severity: copied ? 'success' : 'error',
    detail: copied ? t('components.diagnostics.copied') : t('components.diagnostics.copy_failed'),
    life: 3000,
  });
  return null;
}

watch(serverGroups, (groups) => {
  for (const { id, steps } of groups) {
    if (autoOpened.has(id) || !steps.some(({ status }) => status === 'error' || status === 'warning')) continue;
    autoOpened.add(id);
    opened.value = [...opened.value, id];
  }
});

onMounted(run);

onBeforeUnmount(() => {
  closed = true;
});

defineExpose({ onConfirm, isLoading: running });
</script>
