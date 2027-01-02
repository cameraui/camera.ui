import { useRecordingExport } from '@camera.ui/nvr';
import { useIsMutating } from '@tanstack/vue-query';
import BellOffIcon from '~icons/mdi/bell-off-outline';
import BellIcon from '~icons/mdi/bell-outline';
import PrivateIcon from '~icons/mdi/eye-off';
import PrivacyIcon from '~icons/mdi/eye-off-outline';
import ShowIcon from '~icons/mdi/eye-outline';
import PauseIcon from '~icons/mdi/pause';
import PausedIcon from '~icons/mdi/pause-circle-outline';
import PlayIcon from '~icons/mdi/play';
import RecordIcon from '~icons/mdi/record-circle-outline';
import SnoozedIcon from '~icons/solar/moon-sleep-bold';
import SnoozeIcon from '~icons/solar/moon-sleep-linear';

import { bulkPatchCamerasFn } from '@/api/routes/cameras.js';
import { muteNotificationsFn, NotificationsQuery, unmuteNotificationsFn } from '@/api/routes/notifications.js';
import { toneColor } from '@/common/sensorDisplay.js';
import { formatDayTime, formatDuration, formatList } from '@/common/format.js';
import { extractErrorMessage } from '@/common/utils.js';

import type { BulkPatchCamerasInput, DBCamera, DBHomeAction } from '@shared/types';
import type { CuiHomeActionProps, HomeActionCamera, HomeActionLook, HomeActionPress, HomeActionReason, HomeActionState } from './types.js';

type PauseAction = Exclude<DBHomeAction, 'mute'>;
type ActionText =
  'label' | 'title' | 'idle' | 'idle_title' | 'on' | 'on_title' | 'status' | 'start' | 'start_all' | 'start_for_label' | 'starting' | 'end' | 'end_all' | 'ending';

export const HOME_ACTION_MINUTES = 60;
export const EXTEND_MINUTES = 60;

export const HOME_ACTION_LOOKS: Record<DBHomeAction, HomeActionLook> = {
  snooze: { icon: SnoozeIcon, onIcon: SnoozedIcon, goIcon: PauseIcon, backIcon: PlayIcon, color: toneColor('warn'), right: 'settings:write', hold: false },
  recording: { icon: RecordIcon, onIcon: PausedIcon, goIcon: PauseIcon, backIcon: PlayIcon, color: toneColor('alarm'), right: 'settings:write', hold: true },
  mute: { icon: BellIcon, onIcon: BellOffIcon, goIcon: BellOffIcon, backIcon: BellIcon, color: toneColor('info'), hold: false },
  privacy: { icon: PrivacyIcon, onIcon: PrivateIcon, goIcon: PrivacyIcon, backIcon: ShowIcon, color: toneColor('night'), right: 'privacy:write', hold: false },
};

const PAUSE_MINUTES = [60, 480, 0];
const MUTE_MINUTES = [...MUTE_HOURS.map((hours) => hours * 60), 0];
const MINUTE = 60_000;
const TICK_MS = 10_000;

const RESUME: Record<PauseAction, BulkPatchCamerasInput['cameraData']> = {
  snooze: { detectionSettings: { snooze: false } },
  recording: { recordingSettings: { paused: false } },
  privacy: { privacy: { enabled: false } },
};

export function allowedActions(actions: readonly DBHomeAction[]): DBHomeAction[] {
  return actions.filter((action) => {
    if (action === 'mute' && isSharedAccount()) return false;
    const { right } = HOME_ACTION_LOOKS[action];
    return !right || can(right);
  });
}

export function actionDurations(action: DBHomeAction): number[] {
  return action === 'mute' ? MUTE_MINUTES : PAUSE_MINUTES;
}

export function isActionOn(state: HomeActionState): boolean {
  return state.mode === 'on' || state.mode === 'partial';
}

export function useHomeActions(scope: () => CuiHomeActionProps) {
  const { t } = useI18n();
  const toast = useCuiToast();
  const queryClient = useQueryClient();
  const { say, goLabel } = useActionText();
  const { mutedUntil, cameraMutedUntil, muteFor, unmute } = useNotificationMute();
  const { data: notifications } = new NotificationsQuery().getSettingsQuery();
  const { isAvailable: hasNvr } = useRecordingExport();
  // the mute requests run in the shared composable, these count them while they are out
  const muting = useIsMutating({ predicate: (mutation) => mutation.options.mutationFn === muteNotificationsFn });
  const unmuting = useIsMutating({ predicate: (mutation) => mutation.options.mutationFn === unmuteNotificationsFn });
  const now = useNow({ scheduler: (tick) => useIntervalFn(tick, TICK_MS) });

  const pending = reactive(new Map<PauseAction, 'on' | 'off'>());

  const states = computed(() => scope().actions.map(stateOf));
  const active = computed(() => states.value.filter(isActionOn));

  function stateOf(action: DBHomeAction): HomeActionState {
    const { all, minutes } = scope();
    const cameras = allowedCameras(action);
    const counted = action === 'recording' ? cameras.filter((camera) => camera.recordingSettings?.enabled) : cameras;
    const rows = counted.map((camera) => ({ camera, ...pauseOf(action, camera) }));
    const on = rows.filter((row) => row.on);
    const global = action === 'mute' && all ? mutedUntil.value : undefined;
    const lead: Pick<HomeActionCamera, 'since' | 'until'> | undefined = global ? { until: finite(global) } : [...on].sort(byEnd)[0];
    const reason = reasonOf(action, cameras, counted, all);
    const time = now.value.getTime();

    return {
      action,
      mode: modeOf(reason, on.length, rows.length, !!global),
      pending: pendingOf(action),
      cameras: rows,
      count: on.length,
      since: lead?.since,
      until: lead?.until,
      share: lead?.since && lead.until ? Math.min(Math.max((lead.until - time) / (lead.until - lead.since), 0), 1) : undefined,
      reason,
      durations: actionDurations(action),
      minutes,
    };
  }

  function allowedCameras(action: DBHomeAction): DBCamera[] {
    const { right } = HOME_ACTION_LOOKS[action];
    return right ? scope().cameras.filter((camera) => can(right, camera._id)) : scope().cameras;
  }

  function pauseOf(action: DBHomeAction, camera: DBCamera): Omit<HomeActionCamera, 'camera'> {
    if (action === 'mute') {
      const until = Math.max(mutedUntil.value ?? 0, cameraMutedUntil(camera._id) ?? 0);
      return { on: until > 0, until: until ? finite(until) : undefined };
    }
    const [paused, since, until] = pauseFields(action, camera);
    // the server ends a pause on time, the camera list only learns it on its next load
    const over = until !== undefined && until <= now.value.getTime();
    return { on: !!paused && !over, since, until };
  }

  function reasonOf(action: DBHomeAction, cameras: DBCamera[], counted: DBCamera[], all: boolean): HomeActionReason | undefined {
    if (action === 'mute') {
      if (notifications.value?.enabled === false) return 'notifications_off';
      return all || cameras.length ? undefined : 'no_cameras_room';
    }
    if (action === 'recording' && !hasNvr.value) return 'no_nvr';
    if (!cameras.length) return all ? 'no_cameras' : 'no_cameras_room';
    return counted.length ? undefined : 'no_recording';
  }

  function pendingOf(action: DBHomeAction): 'on' | 'off' | undefined {
    if (action !== 'mute') return pending.get(action);
    if (muting.value) return 'on';
    return unmuting.value ? 'off' : undefined;
  }

  function find(action: DBHomeAction): HomeActionState {
    return states.value.find((state) => state.action === action) ?? stateOf(action);
  }

  function go(action: DBHomeAction, minutes: number) {
    const cameras = find(action).cameras.map((row) => row.camera);
    if (action === 'mute') {
      muteFor(minutes || undefined, scope().all ? undefined : ids(cameras));
      return;
    }
    pause(action, cameras, minutes ? Date.now() + minutes * MINUTE : undefined);
  }

  function back(action: DBHomeAction) {
    const on = onCameras(find(action));
    if (action !== 'mute') {
      patch(action, 'off', on, RESUME[action]);
      return;
    }
    const named = ids(scope().cameras);
    unmute(named.length ? named : undefined);
  }

  function extend(action: DBHomeAction) {
    const state = find(action);
    if (!state.until) return;
    const until = state.until + EXTEND_MINUTES * MINUTE;
    if (action !== 'mute') {
      pause(action, onCameras(state), until);
      return;
    }
    muteFor(Math.round((until - Date.now()) / MINUTE), scope().all && mutedUntil.value ? undefined : ids(onCameras(state)));
  }

  function resumeAll() {
    for (const state of active.value) back(state.action);
  }

  function pressOf(state: HomeActionState): HomeActionPress | undefined {
    const { action } = state;
    if (state.pending || state.mode === 'na') return undefined;
    if (isActionOn(state)) return { resumes: true, label: say(action, 'end'), short: say(action, 'end'), guarded: false, run: () => back(action) };
    return {
      resumes: false,
      label: goLabel(action, state.minutes),
      short: say(action, 'start'),
      guarded: HOME_ACTION_LOOKS[action].hold,
      run: () => go(action, state.minutes),
    };
  }

  function pause(action: PauseAction, cameras: DBCamera[], until: number | undefined) {
    patch(action, 'on', cameras, pauseData(action, until));
  }

  async function patch(action: PauseAction, direction: 'on' | 'off', cameras: DBCamera[], cameraData: BulkPatchCamerasInput['cameraData']) {
    if (!cameras.length || pending.has(action)) return;
    pending.set(action, direction);
    try {
      const { failed } = await bulkPatchCamerasFn({ cameranames: cameras.map((camera) => camera.name), cameraData });
      if (failed.length) toast.add({ severity: 'error', detail: t('quick_actions.menu.failed', { names: formatList(failed.map((entry) => entry.id)) }), life: 5000 });
    } catch (error) {
      toast.add({ severity: 'error', detail: extractErrorMessage(error), life: 4000 });
    } finally {
      await queryClient.refetchQueries({ queryKey: ['camerasList'] });
      pending.delete(action);
    }
  }

  return { states, active, go, back, extend, resumeAll, pressOf };
}

export function useActionText() {
  const { t } = useI18n();
  const now = useNow({ scheduler: (tick) => useIntervalFn(tick, TICK_MS) });

  function say(action: DBHomeAction, key: ActionText): string {
    return t(`quick_actions.${action}.${key}`);
  }

  function goLabel(action: DBHomeAction, minutes: number): string {
    const duration = durationLabel(minutes);
    if (action === 'recording') return minutes ? t('quick_actions.recording.start_for_hold', { duration }) : t('quick_actions.recording.start_no_end_hold');
    return minutes ? t(`quick_actions.${action}.start_for`, { duration }) : t(`quick_actions.${action}.start_no_end`);
  }

  function durationLabel(minutes: number, unitDisplay: 'short' | 'narrow' = 'short'): string {
    return minutes ? formatDuration(minutes * MINUTE, unitDisplay) : t('common.time.no_end');
  }

  function leftText(state: HomeActionState): string {
    return formatDuration(minutesLeft(state) * MINUTE);
  }

  function heroLeft(state: HomeActionState): string {
    const minutes = minutesLeft(state);
    if (minutes < 60) return t('quick_actions.menu.minutes_left', { minutes });
    return t('quick_actions.menu.hours_left', { time: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` });
  }

  function minutesLeft(state: HomeActionState): number {
    return Math.max(1, Math.ceil(((state.until ?? 0) - now.value.getTime()) / MINUTE));
  }

  function countText(state: HomeActionState): string {
    return t('quick_actions.menu.count', { count: state.count, total: state.cameras.length });
  }

  function partlyText(state: HomeActionState): string {
    return t(`quick_actions.${state.action}.on_partly`, { count: state.count, total: state.cameras.length });
  }

  function onText(action: DBHomeAction, { since, until }: Pick<HomeActionCamera, 'since' | 'until'>): string {
    if (until) return t(`quick_actions.${action}.on_until`, { time: formatDayTime(until) });
    return since && action !== 'mute' ? t(`quick_actions.${action}.on_since`, { time: formatDayTime(since) }) : say(action, 'on');
  }

  function statusText(action: DBHomeAction, { since, until }: Pick<HomeActionCamera, 'since' | 'until'>): string {
    if (until) return t(`quick_actions.${action}.status_until`, { time: formatDayTime(until) });
    return since && action !== 'mute' ? t(`quick_actions.${action}.status_since`, { time: formatDayTime(since) }) : say(action, 'status');
  }

  function busyText(state: HomeActionState): string {
    return say(state.action, state.pending === 'off' ? 'ending' : 'starting');
  }

  function camerasText(state: HomeActionState): string {
    return t('cameras.page.count', { count: state.cameras.length });
  }

  function lineOf(state: HomeActionState, place: string): string {
    if (state.mode === 'na') return t(`quick_actions.unavailable.${state.reason!}`);
    if (state.pending) return busyText(state);
    if (state.mode === 'idle') return `${place} · ${say(state.action, 'idle')}`;
    if (state.mode === 'on') return `${place} · ${onText(state.action, state)}`;
    return `${place} · ${partlyText(state)}`;
  }

  function summaryOf(state: HomeActionState): string {
    const { action } = state;
    if (state.mode === 'na') return t(`quick_actions.unavailable.${state.reason!}`);
    if (state.pending) return busyText(state);
    if (state.mode === 'idle') return state.cameras.length ? `${say(action, 'idle_title')} · ${camerasText(state)}` : say(action, 'idle_title');
    if (state.mode === 'partial') return partlyText(state);
    if (state.until) return `${say(action, 'on_title')} · ${t('common.time.left', { duration: leftText(state) })}`;
    return state.since && action !== 'mute' ? t(`quick_actions.${action}.on_title_since`, { time: formatDayTime(state.since) }) : say(action, 'on_title');
  }

  function shortOf(state: HomeActionState): string {
    if (state.mode === 'na') return t('quick_actions.menu.unavailable');
    if (state.mode === 'idle') return say(state.action, 'idle');
    if (state.mode === 'partial') return countText(state);
    return state.until ? formatDuration(minutesLeft(state) * MINUTE, 'narrow') : say(state.action, 'on');
  }

  return { say, goLabel, durationLabel, leftText, heroLeft, countText, onText, statusText, busyText, camerasText, lineOf, summaryOf, shortOf };
}

function pauseFields(action: PauseAction, camera: DBCamera): [boolean | undefined, number | undefined, number | undefined] {
  if (action === 'snooze') return [camera.detectionSettings?.snooze, camera.detectionSettings?.snoozeSince, camera.detectionSettings?.snoozeUntil];
  if (action === 'recording') return [camera.recordingSettings?.paused, camera.recordingSettings?.pausedSince, camera.recordingSettings?.pausedUntil];
  return [camera.privacy?.enabled, camera.privacy?.since, camera.privacy?.until];
}

function pauseData(action: PauseAction, until: number | undefined): BulkPatchCamerasInput['cameraData'] {
  if (action === 'snooze') return { detectionSettings: { snooze: true, snoozeUntil: until } };
  if (action === 'recording') return { recordingSettings: { paused: true, pausedUntil: until } };
  return { privacy: { enabled: true, until } };
}

function modeOf(reason: HomeActionReason | undefined, on: number, total: number, global: boolean): HomeActionState['mode'] {
  if (reason) return 'na';
  if (global || (on && on === total)) return 'on';
  return on ? 'partial' : 'idle';
}

function byEnd(a: Pick<HomeActionCamera, 'until'>, b: Pick<HomeActionCamera, 'until'>): number {
  return (a.until ?? Infinity) - (b.until ?? Infinity);
}

function onCameras(state: HomeActionState): DBCamera[] {
  return state.cameras.filter((row) => row.on).map((row) => row.camera);
}

function ids(cameras: DBCamera[]): string[] {
  return cameras.map((camera) => camera._id);
}

function finite(until: number): number | undefined {
  return Number.isFinite(until) ? until : undefined;
}
