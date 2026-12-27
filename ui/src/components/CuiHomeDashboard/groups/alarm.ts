import { ContactProperty, SecuritySystemProperty, SecuritySystemState, sensorMeta, SensorType, SirenProperty } from '@camera.ui/sdk';
import SoundIcon from '~icons/mdi/bullhorn-outline';
import SilenceIcon from '~icons/mdi/volume-off';
import WindowClosedIcon from '~icons/mdi/window-closed';
import WindowOpenIcon from '~icons/mdi/window-open';

import { securityColor, sensorIcon, sensorPropertySpec, sensorStatus, sensorTypeIcon, toneColor } from '@/common/sensorDisplay.js';
import { shortMoment } from '@/components/CuiSensorTile/useSensorHistory.js';

import { useGroupSend } from './groupControl.js';
import { detectorColor, names, useSafetyGroup } from './safety.js';
import { useSince } from './since.js';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { Component } from 'vue';

export interface HomeAlarmAction {
  icon: Component;
  label: string;
  ariaLabel: string;
  guarded: boolean;
  ready: boolean;
  press: () => void;
}

export interface HomeAlarmRow {
  key: string;
  sensor?: ReactiveSensor;
  icon: Component;
  name: string;
  state: string;
  on: boolean;
  color: string;
  offline?: boolean;
  action?: HomeAlarmAction;
}

export interface CuiHomeAlarmRowProps {
  row: HomeAlarmRow;
  narrow: boolean;
  interactive: boolean;
}

export interface CuiHomeAlarmRowEmits {
  (e: 'hint', shown: boolean): void;
}

const SYSTEM = sensorMeta(SensorType.SecuritySystem)!;
const MODES = SYSTEM.semantics!.states!;
const STATES = SYSTEM.properties[SecuritySystemProperty.CurrentState].values!;

export function useAlarmGroup(sensors: () => ReactiveSensor[]) {
  const { t } = useI18n();
  const { send } = useGroupSend();
  const { detectors, hits, sirens, sounding, alarmText, silence } = useSafetyGroup(sensors);

  const systems = computed(() => sensors().filter((sensor) => sensor.type === SensorType.SecuritySystem));
  const contacts = computed(() => sensors().filter((sensor) => sensor.type === SensorType.Contact));
  const panel = computed<ReactiveSensor | undefined>(() => systems.value[0]);
  const ready = computed(() => systems.value.filter(online));
  const since = useSince(() => systems.value, { property: () => SecuritySystemProperty.CurrentState });

  const current = computed(() => panel.value?.getProperty<number>(SecuritySystemProperty.CurrentState));
  const mode = computed(() => panel.value?.getProperty<number>(SecuritySystemProperty.TargetState) ?? current.value);
  const alarmed = computed(() => ready.value.find((system) => system.getProperty(SecuritySystemProperty.CurrentState) === SecuritySystemState.AlarmTriggered));
  const armed = computed(() => mode.value !== undefined && mode.value !== SecuritySystemState.Disarmed);
  const pending = computed(() => !alarmed.value && current.value !== undefined && current.value !== mode.value);
  const armModes = computed(() =>
    panel.value
      ? Object.values(sensorPropertySpec(panel.value, SecuritySystemProperty.TargetState)?.values ?? {})
          .map(Number)
          .filter((value) => value !== SecuritySystemState.Disarmed)
      : [],
  );
  const opened = computed(() => contacts.value.filter((contact) => online(contact) && contact.getProperty(ContactProperty.Detected) === true));
  const color = computed(() => {
    if (!panel.value || alarmed.value) return toneColor('alarm');
    return securityColor(mode.value) ?? toneColor('ok');
  });
  const cause = computed(() => [...hits.value, ...opened.value][0]?.displayName.value);

  const openText = computed(() =>
    opened.value.length ? t('home_groups.alarm.names_open', { names: names(opened.value), count: opened.value.length }) : t('home_groups.openings.all_closed'),
  );
  const sinceText = computed(() => {
    const at = panel.value && since.get(panel.value.id);
    if (!at || mode.value === undefined) return modeLabel(mode.value);
    return t(`home_groups.alarm_since.${modeName(mode.value)}`, { time: shortMoment(at, Date.now()) });
  });
  const sirenText = computed(() =>
    sounding.value.length ? t('home_groups.alarm.sirens_on', { names: names(sounding.value) }) : t('home_groups.alarm.count_off', { count: sirens.value.length }),
  );

  const sirenAction = computed<HomeAlarmAction>(() =>
    sounding.value.length
      ? {
          icon: SilenceIcon,
          label: t('sensor_controls.siren.silence_short'),
          ariaLabel: t('home_groups.alarm.silence_sirens'),
          guarded: false,
          ready: true,
          press: silence,
        }
      : {
          icon: SoundIcon,
          label: t('sensor_controls.siren.sound'),
          ariaLabel: t('home_groups.alarm.sound_sirens'),
          guarded: true,
          ready: sirens.value.some(online),
          press: sound,
        },
  );
  const sirensRow = computed<HomeAlarmRow>(() => ({
    key: 'sirens',
    icon: sensorTypeIcon(SensorType.Siren, sounding.value.length > 0),
    name: t('home_groups.alarm.sirens'),
    state: sirenText.value,
    on: sounding.value.length > 0,
    color: toneColor('alarm'),
    offline: !sirens.value.some(online),
    action: sirenAction.value,
  }));
  const sirenRows = computed(() => sirens.value.map(sirenRow));
  const watchRows = computed<HomeAlarmRow[]>(() => {
    const rows: HomeAlarmRow[] = [];
    if (contacts.value.length) {
      rows.push({
        key: 'contacts',
        icon: opened.value.length ? WindowOpenIcon : WindowClosedIcon,
        name: t('home_groups.openings.title'),
        state: openText.value,
        on: opened.value.length > 0,
        color: toneColor('warn'),
        offline: !contacts.value.some(online),
      });
    }
    if (detectors.value.length) {
      const first = hits.value[0];
      const shown = first ?? detectors.value[0];
      rows.push({
        key: 'detectors',
        icon: sensorIcon(shown.type, shown),
        name: t('home_groups.safety.title'),
        state: first ? alarmText.value : t('home_groups.safety.count_quiet', { count: detectors.value.length }),
        on: !!first,
        color: first ? detectorColor(first) : toneColor('alarm'),
        offline: !detectors.value.some(online),
      });
    }
    return rows;
  });

  // the list shows every member on its own row, each opens its own sheet
  const memberRows = computed(() => [
    ...(panel.value ? [memberRow(panel.value, armed.value || !!alarmed.value, color.value)] : []),
    ...sirenRows.value,
    ...contacts.value.map((contact) => memberRow(contact, opened.value.includes(contact), toneColor('warn'))),
    ...detectors.value.map((detector) =>
      memberRow(detector, hits.value.includes(detector), hits.value.includes(detector) ? detectorColor(detector) : toneColor('alarm')),
    ),
  ]);

  function modeLabel(value: number | undefined): string {
    const name = nameOf(STATES, value);
    return name ? t(`sensor_states.securitySystem.${name}`) : '--';
  }

  function memberRow(sensor: ReactiveSensor, on: boolean, color: string): HomeAlarmRow {
    return {
      key: sensor.id,
      sensor,
      icon: sensorIcon(sensor.type, sensor),
      name: sensor.displayName.value,
      state: online(sensor) ? sensorStatus(sensor.type, sensor, t) : t('common.state.offline'),
      on,
      color,
      offline: !online(sensor),
    };
  }

  function sirenRow(siren: ReactiveSensor): HomeAlarmRow {
    const name = siren.displayName.value;
    const on = sounding.value.includes(siren);
    return {
      ...memberRow(siren, on, toneColor('alarm')),
      action: {
        icon: on ? SilenceIcon : SoundIcon,
        label: on ? t('sensor_controls.siren.silence_short') : t('sensor_controls.siren.sound'),
        ariaLabel: t(`home_groups.alarm.${on ? 'silence_one' : 'sound_one'}`, { name }),
        guarded: !on,
        ready: online(siren),
        press: () => send([siren], (target) => target.setProperty(SirenProperty.Active, !on)),
      },
    };
  }

  function arm(value: number) {
    send(ready.value, (system) => system.setProperty(SecuritySystemProperty.TargetState, value));
  }

  function disarm() {
    send(ready.value, (system) => system.setProperty(SecuritySystemProperty.TargetState, SecuritySystemState.Disarmed));
    // the sirens the alarm set off stop with it
    silence();
  }

  function sound() {
    send(sirens.value.filter(online), (siren) => siren.setProperty(SirenProperty.Active, true));
  }

  return {
    panel,
    ready,
    sirens,
    contacts,
    sounding,
    opened,
    mode,
    alarmed,
    armed,
    pending,
    armModes,
    color,
    cause,
    openText,
    sinceText,
    sirenText,
    sirenAction,
    sirensRow,
    sirenRows,
    watchRows,
    memberRows,
    modeLabel,
    modeName,
    arm,
    disarm,
  };
}

function modeName(value: number): string | undefined {
  return nameOf(MODES, value);
}

function nameOf(values: Record<string, unknown>, value: number | undefined): string | undefined {
  return Object.keys(values).find((name) => values[name] === value);
}

function online(sensor: ReactiveSensor): boolean {
  return sensor.online.value;
}
