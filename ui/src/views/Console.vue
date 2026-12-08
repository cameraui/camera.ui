<template>
  <div class="h-full w-full relative">
    <CuiTopbarSlot position="left">
      <Button severity="secondary" text class="cui-button p-2 text-color non-draggable-region" @click="goBack('/menu')">
        <template #icon>
          <i-weui:back-filled class="w-6 h-6" />
        </template>
      </Button>
    </CuiTopbarSlot>

    <CuiTopNavbar :left-offset="navbarOffset" scrollable animate>
      <template v-if="mobileSearchActive" #full>
        <CuiTopNavbarItem class="sm:hidden" @click="closeMobileSearch">
          <template #icon>
            <i-carbon:arrow-left class="text-sm" />
          </template>
        </CuiTopNavbarItem>
        <IconField class="w-full sm:hidden">
          <InputIcon>
            <i-carbon:search class="text-sm" />
          </InputIcon>
          <InputText ref="mobileSearchInput" v-model="filter" :placeholder="$t('components.form.placeholder.search')" class="text-xs h-8 w-full" />
        </IconField>
      </template>

      <template v-if="!mobileSearchActive" #left>
        <CuiTopNavbarItem
          type="dropdown"
          :label="$t(source === 'logs' ? 'views.console.source_logs' : 'views.console.source_connection')"
          :menu-open="sourceMenuRef?.isOpen"
          @click="(e) => sourceMenuRef?.toggleMenu(e)"
        />
        <CuiTopNavbarItem
          v-if="source === 'logs'"
          :label="$t('views.console.levels')"
          :active="selectedLevels.length < logLevels.length"
          :menu-open="levelMenuRef?.isOpen"
          @click="(e) => levelMenuRef?.toggleMenu(e)"
        >
          <template #icon>
            <i-mdi:filter-variant class="w-4 h-4" />
          </template>
        </CuiTopNavbarItem>
      </template>

      <template v-if="!mobileSearchActive" #right>
        <CuiTopNavbarItem class="sm:hidden" @click="openMobileSearch">
          <template #icon>
            <i-carbon:search class="text-sm" />
          </template>
        </CuiTopNavbarItem>

        <IconField class="hidden sm:flex">
          <InputIcon>
            <i-carbon:search class="text-sm" />
          </InputIcon>
          <InputText v-model="filter" :placeholder="$t('components.form.placeholder.search')" class="text-xs h-8 w-40" />
        </IconField>
      </template>
    </CuiTopNavbar>

    <div class="w-full h-full flex flex-col" :style="{ paddingTop: `${TOPNAVBAR_HEIGHT}px` }">
      <div ref="scrollEl" class="flex-1 min-h-0 overflow-auto p-2 font-mono text-[11px] leading-snug">
        <CuiEmptyState
          v-if="!filtered.length"
          class="h-full font-sans"
          :title="source === 'connection' || logging ? $t('views.console.empty') : $t('views.console.logging_off')"
          :hint="source === 'connection' || logging ? $t('views.console.empty_hint') : $t('views.console.logging_off_hint')"
        >
          <template #icon>
            <i-mdi:bug />
          </template>
        </CuiEmptyState>
        <div v-for="(e, i) in filtered" :key="i" class="whitespace-pre-wrap break-words py-0.5 border-b border-white/5" :class="levelClass(e.level)">
          <span class="text-muted">{{ time(e.t) }}</span>
          <span class="opacity-70">
            <template v-if="e.level">[{{ e.level.toUpperCase() }}] </template>[{{ e.scope }}]</span
          >
          {{ e.msg }}
        </div>
      </div>
    </div>

    <CuiFloatingButtonGroup class="dark-mode">
      <CuiSpeedDial :model="menuItems" subtle />
      <CuiFloatingButton
        :tooltip-props="{ value: logging ? $t('views.console.stop_logging') : $t('views.console.start_logging') }"
        :button-props="{ class: 'text-white' }"
        subtle
        :icon="logging ? StopIcon : RecordIcon"
        :icon-props="{ width: '100%', height: '100%' }"
        @click="toggleLogging"
      />
    </CuiFloatingButtonGroup>

    <CuiMenu ref="sourceMenuRef" :items="sourceMenuItems" />

    <CuiMenu ref="levelMenuRef" :items="levelMenuItems" :auto-hide="false" />
  </div>
</template>

<script setup lang="ts">
import { buildExport, Logger } from '@camera.ui/logger';
import CleanIcon from '~icons/carbon/clean';
import RecordIcon from '~icons/carbon/recording-filled';
import StopIcon from '~icons/carbon/stop-filled';
import CopyIcon from '~icons/lucide/copy';
import DownloadIcon from '~icons/lucide/download';
import RefreshIcon from '~icons/lucide/refresh-cw';

import { copyToClipboard } from '@/common/utils.js';
import { TOPNAVBAR_HEIGHT } from '@/components/CuiTopNavbar/types.js';
import { isCapacitor } from '@/connection/index.js';
import { getConnection, isConnectionBooted } from '@/connection/instance.js';

import type CuiMenu from '@/components/CuiMenu/CuiMenu.vue';
import type { MenuItem } from '@/components/CuiMenu/types.js';
import type { CuiSpeedDialItem } from '@/components/CuiSpeedDial/types.js';
import type { LogEntry, LogLevel } from '@camera.ui/logger';
import type { JournalEntry } from '@camera.ui/transport';

type ConsoleSource = 'logs' | 'connection';

interface ConsoleRow {
  t: number;
  level?: LogLevel;
  scope: string;
  msg: string;
}

const props = withDefaults(
  defineProps<{
    navbarWidth?: number;
    navbarLeft?: number;
  }>(),
  {
    navbarWidth: 0,
    navbarLeft: 0,
  },
);

const { goBack } = useBackNavigation();
const toast = useCuiToast();
const { t } = useI18n();
const { registerScrollToTop } = useCuiTopbarSlots();

const { navbarWidth, navbarLeft } = toRefs(props);
const navbarOffset = computed(() => navbarWidth.value + navbarLeft.value);

const logLevels: LogLevel[] = ['debug', 'log', 'info', 'warn', 'error'];

const source = ref<ConsoleSource>('logs');
const entries = ref<LogEntry[]>([]);
const journalEntries = shallowRef<JournalEntry[]>([]);
const filter = ref('');
const selectedLevels = ref<LogLevel[]>([...logLevels]);
const scrollEl = ref<HTMLElement | null>(null);
const mobileSearchActive = ref(false);
const mobileSearchInput = useTemplateRef<{ $el: HTMLElement }>('mobileSearchInput');
const sourceMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('sourceMenuRef');
const levelMenuRef = useTemplateRef<InstanceType<typeof CuiMenu>>('levelMenuRef');

const recording = ref(Logger.isRecording());
const debugOn = ref(Logger.isDebug());
const stickToBottom = ref(true);
const nativePlatform = ref('web');

if (isCapacitor) {
  import('@capacitor/core').then(({ Capacitor }) => (nativePlatform.value = Capacitor.getPlatform())).catch(() => {});
}

useEventListener(scrollEl, 'scroll', onScroll, { passive: true });

let offEntries: (() => void) | undefined;
let offFlags: (() => void) | undefined;
let offJournal: (() => void) | undefined;

const sourceMenuItems = computed<MenuItem[]>(() =>
  (['logs', 'connection'] as const).map((key) => ({
    key,
    label: t(`views.console.source_${key}`),
    active: source.value === key,
    onClick: () => setSource(key),
  })),
);

const levelMenuItems = computed<MenuItem[]>(() =>
  logLevels.map((level) => ({
    key: level,
    label: t(`views.console.level.${level}`),
    toggle: true,
    toggleState: selectedLevels.value.includes(level),
    onClick: () => toggleLevel(level),
  })),
);

const logging = computed(() => recording.value && debugOn.value);

const menuItems = computed<CuiSpeedDialItem[]>(() => [
  { label: t('views.console.refresh'), icon: RefreshIcon, command: refresh },
  { label: t('views.console.copy'), icon: CopyIcon, command: copy },
  { label: t('views.console.export'), icon: DownloadIcon, command: exportEntries },
  { label: t('views.console.clear'), icon: CleanIcon, command: clear },
]);

const filtered = computed<ConsoleRow[]>(() => {
  const q = filter.value.trim().toLowerCase();
  if (source.value === 'connection') {
    return journalEntries.value
      .map((e) => ({ t: e.t, scope: e.scope, msg: e.detail ? `${e.msg} — ${e.detail}` : e.msg }))
      .filter((e) => !q || e.msg.toLowerCase().includes(q) || e.scope.toLowerCase().includes(q));
  }
  const active = new Set(selectedLevels.value);
  return entries.value.filter((e) => {
    if (!active.has(e.level)) return false;
    if (q && !e.msg.toLowerCase().includes(q)) return false;
    return true;
  });
});

function time(t: number): string {
  const d = new Date(t);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function levelClass(level?: LogLevel): string {
  if (level === 'error') return 'text-red-400';
  if (level === 'warn') return 'text-amber-400';
  if (level === 'debug') return 'text-sky-400';
  return 'text-color';
}

function setSource(next: ConsoleSource): void {
  if (source.value === next) return;
  source.value = next;
  refresh();
}

function toggleLevel(level: LogLevel): void {
  selectedLevels.value = selectedLevels.value.includes(level) ? selectedLevels.value.filter((l) => l !== level) : [...selectedLevels.value, level];
}

function toggleLogging(): void {
  const enabled = !logging.value;
  Logger.setDebug(enabled);
  Logger.setRecording(enabled);
}

function openMobileSearch(): void {
  mobileSearchActive.value = true;
  nextTick(() => mobileSearchInput.value?.$el?.focus());
}

function closeMobileSearch(): void {
  mobileSearchActive.value = false;
  filter.value = '';
}

async function scrollToBottom(): Promise<void> {
  await nextTick();
  if (scrollEl.value) scrollEl.value.scrollTop = scrollEl.value.scrollHeight;
}

function onScroll(): void {
  const el = scrollEl.value;
  if (!el) return;
  stickToBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
}

function scrollToTop(): void {
  scrollEl.value?.scrollTo({ top: 0, behavior: 'smooth' });
}
registerScrollToTop(scrollToTop);

function refresh(): void {
  entries.value = Logger.entries();
  if (isConnectionBooted()) journalEntries.value = getConnection().journal.list();
  scrollToBottom();
}

function diagnosticContext(): Record<string, unknown> {
  return {
    platform: nativePlatform.value,
    userAgent: navigator.userAgent,
    url: window.location.href,
    generatedAt: new Date().toISOString(),
  };
}

function buildText(): string {
  if (source.value === 'connection') {
    return isConnectionBooted() ? getConnection().journal.exportText() : '';
  }
  return buildExport({ entries: entries.value, context: diagnosticContext() });
}

async function copy(): Promise<void> {
  const ok = await copyToClipboard(buildText());
  if (ok) {
    toast.add({ severity: 'success', summary: t('views.console.copied') });
  } else {
    toast.add({ severity: 'error', summary: t('views.console.copy_failed') });
  }
}

async function exportEntries(): Promise<void> {
  const name = source.value === 'connection' ? 'connection' : 'logs';
  const blob = new Blob([buildText()], { type: 'text/plain' });
  await download({ blob, filename: `camera-ui-${name}-${Date.now()}.txt`, mimeType: 'text/plain' });
}

function clear(): void {
  if (source.value === 'connection') {
    if (isConnectionBooted()) getConnection().journal.clear();
  } else {
    Logger.clear();
  }
  refresh();
  toast.add({ severity: 'success', summary: t('views.console.cleared') });
}

watch(filtered, () => {
  if (stickToBottom.value) scrollToBottom();
});

onMounted(() => {
  refresh();
  offEntries = Logger.onEntries((list) => {
    entries.value = list.slice();
  });
  offFlags = Logger.onChange(() => {
    recording.value = Logger.isRecording();
    debugOn.value = Logger.isDebug();
  });
  if (isConnectionBooted()) {
    const journal = getConnection().journal;
    offJournal = journal.subscribe(() => {
      journalEntries.value = journal.list();
    });
  }
});

onUnmounted(() => {
  offEntries?.();
  offFlags?.();
  offJournal?.();
});
</script>
