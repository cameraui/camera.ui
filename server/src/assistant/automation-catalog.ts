import { randomBytes } from 'node:crypto';

import { BASE_AUDIO_LABELS } from '@camera.ui/sdk';

import { withCameraList } from '../automations/detectionCameras.js';
import { DETECTION_KINDS, DETECTION_PHASES } from '../automations/triggers/detectionMatcher.js';
import { getObservableSensorProperties, getWritableSensorProperties, sensorPropertySpec } from '../sensors/types.js';

import type { SensorPropertySpec } from '@camera.ui/sdk';
import type { DBAutomationEdge, DBAutomationNode } from '../api/database/types.js';

export interface CatalogField {
  name: string;
  type: string;
  required?: boolean;
  description: string;
}

export interface CatalogNode {
  type: string;
  description: string;
  fields: CatalogField[];
  handles?: string[];
}

export interface FlowNodeInput {
  id: string;
  type: string;
  data?: Record<string, unknown>;
}

export interface FlowEdgeInput {
  source: string;
  target: string;
  sourceHandle?: string;
}

export interface CatalogSensor {
  type: string;
  propertySpecs: Readonly<Record<string, SensorPropertySpec>>;
}

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const TEMPLATE = /\{\{.*\}\}/;
const LAYOUT_X = 320;
const LAYOUT_Y = 192;
const LAYOUT_ROW = 224;
const LAYOUT_COLUMN = 280;

export const AUTOMATION_CATALOG: CatalogNode[] = [
  {
    type: 'trigger-detection',
    description: 'Fires when a camera detects something: an object, a known face, a license plate, a sound or a classifier result. Exactly one trigger per automation.',
    fields: [
      { name: 'cameraIds', type: 'string[]', description: 'Camera ids from the cameras list; empty = every camera, also cameras added later' },
      {
        name: 'eventPhase',
        type: 'string[]',
        description:
          '["start"] fires once per event as soon as it matches, the usual choice. ["end"] fires once when a matching event is over, ' +
          `["update"] repeats while it lasts. Also ${DETECTION_PHASES.filter((phase) => phase.startsWith('segment')).join(', ')} for single segments`,
      },
      {
        name: 'detectionLabels',
        type: 'string[]',
        description: `What to detect: ${DETECTION_KINDS.join(' | ')}; any one of them fires, empty = any detection`,
      },
      { name: 'confidenceThreshold', type: 'number', description: '0 to 1, minimum score of person, vehicle or animal' },
      { name: 'faceFilter', type: 'string[]', description: 'With face: names as the known faces list spells them; empty = any known face' },
      { name: 'licensePlateFilter', type: 'string[]', description: 'With license_plate: plates, case, spaces and dashes do not matter; empty = any plate' },
      { name: 'audioLabels', type: 'string[]', description: `With audio: ${BASE_AUDIO_LABELS.join(', ')}; empty = any sound` },
      {
        name: 'classifierFilter',
        type: 'string[]',
        description: 'With classifier: a category or result a classifier plugin reports, e.g. bird or woodpecker; empty = any result',
      },
    ],
  },
  {
    type: 'trigger-sensor',
    description: 'Fires when a sensor property changes.',
    fields: [
      { name: 'sensorId', type: 'string', required: true, description: 'Sensor id from the sensors list' },
      { name: 'properties', type: 'string[]', description: 'Property names to watch, e.g. the stateProperty of the sensor; empty = any' },
      { name: 'value', type: 'string', description: 'Fire only when the property changes to this value; empty = any change' },
      { name: 'forMs', type: 'number', description: 'With value: fire once the property has kept the value this many ms, e.g. 600000 for "open for 10 minutes"' },
      { name: 'throttleMs', type: 'number', description: 'Fire at most once per this many ms, for values that change many times a second' },
    ],
  },
  {
    type: 'trigger-sun',
    description: 'Fires at sunrise, sunset, dawn or dusk at the location set under Settings, System.',
    fields: [
      { name: 'event', type: 'string', required: true, description: 'sunrise | sunset | dawn | dusk' },
      { name: 'offsetMinutes', type: 'number', description: 'Minutes after the event, negative = before' },
    ],
  },
  {
    type: 'trigger-schedule',
    description: 'Fires on a schedule.',
    fields: [{ name: 'cron', type: 'string', required: true, description: 'Five field cron, e.g. "0 20 * * *" for 20:00 daily, "*/15 * * * *" every 15 minutes' }],
  },
  {
    type: 'trigger-system',
    description:
      'Fires on a system event. With category plugin and eventType plugin:notification it fires on every push notification that plugin sends, ' +
      'so any plugin alert becomes a trigger: follow it with condition-ifelse on {{system.title}} or a data field such as {{system.type}} ' +
      '(text-alert, detection, episode) and {{system.alertTitle}}.',
    fields: [
      { name: 'category', type: 'string', required: true, description: 'system | plugin | camera' },
      {
        name: 'eventType',
        type: 'string',
        required: true,
        description:
          'system:started | system:shutdown | plugin:started | plugin:stopped | plugin:error | plugin:notification | ' +
          'camera:connected | camera:disconnected | camera:added | camera:removed',
      },
      { name: 'targetId', type: 'string', description: 'Plugin or camera id to restrict to; empty = any' },
    ],
  },
  {
    type: 'trigger-manual',
    description: 'Runs only when started by hand or by the assistant.',
    fields: [],
  },
  {
    type: 'condition-time',
    description: 'Continues on "true" inside the time window, "false" outside. Overnight windows like 22:00 to 06:00 work.',
    fields: [
      { name: 'startTime', type: 'string', description: 'HH:MM, when startSun is not set' },
      { name: 'endTime', type: 'string', description: 'HH:MM, when endSun is not set' },
      { name: 'startSun', type: 'string', description: 'sunrise | sunset | dawn | dusk instead of startTime' },
      { name: 'startOffset', type: 'number', description: 'Minutes added to startSun, negative = before' },
      { name: 'endSun', type: 'string', description: 'sunrise | sunset | dawn | dusk instead of endTime, e.g. startSun sunset and endSun sunrise for "while dark"' },
      { name: 'endOffset', type: 'number', description: 'Minutes added to endSun' },
      { name: 'days', type: 'number[]', description: 'Weekdays 0 (Sunday) to 6; empty = every day' },
    ],
    handles: ['true', 'false'],
  },
  {
    type: 'condition-wait',
    description:
      'Pauses the run until a sensor property has a value or a new detection happens, at most timeoutMs. ' +
      'Continues on "true" when it happened, on "false" when the time ran out.',
    fields: [
      { name: 'waitFor', type: 'string', required: true, description: 'sensor | detection' },
      { name: 'timeoutMs', type: 'number', required: true, description: 'Longest wait in ms, at most 86400000 (24 hours)' },
      { name: 'sensorId', type: 'string', description: 'With sensor: sensor id' },
      { name: 'property', type: 'string', description: 'With sensor: property to watch, e.g. the stateProperty' },
      { name: 'value', type: 'string', description: 'With sensor: the value to wait for, templates allowed' },
      { name: 'cameraIds', type: 'string[]', description: 'With detection: camera ids; empty = every camera' },
      { name: 'detectionLabels', type: 'string[]', description: `With detection: ${DETECTION_KINDS.join(', ')}; empty = any` },
      { name: 'confidenceThreshold', type: 'number', description: 'With detection: 0 to 1' },
    ],
    handles: ['true', 'false'],
  },
  {
    type: 'condition-cooldown',
    description: 'Lets the run through at most once per period and continues on "true", otherwise on "false". The time is kept across restarts.',
    fields: [
      { name: 'periodMs', type: 'number', required: true, description: 'Length of the period in ms, e.g. 900000 for 15 minutes' },
      { name: 'key', type: 'string', description: 'Template for a separate period per value, e.g. {{event.cameraId}} for once per camera; empty = one period' },
    ],
    handles: ['true', 'false'],
  },
  {
    type: 'condition-ifelse',
    description: 'Compares two values, templates allowed. Continues on "true" or "false".',
    fields: [
      { name: 'leftOperand', type: 'string', required: true, description: 'Value or template, e.g. {{event.label}}' },
      { name: 'operator', type: 'string', required: true, description: '== | != | > | < | >= | <= | contains | startsWith | endsWith' },
      { name: 'rightOperand', type: 'string', required: true, description: 'Value to compare with' },
    ],
    handles: ['true', 'false'],
  },
  {
    type: 'condition-sensorstate',
    description: 'Checks the live state of a sensor. Continues on "true" or "false".',
    fields: [
      { name: 'sensorId', type: 'string', required: true, description: 'Sensor id' },
      {
        name: 'conditions',
        type: '{property: string, expectedValue: string}[]',
        required: true,
        description: 'Properties and the values they must have, for the stateProperty a value from stateValues of the sensor',
      },
      { name: 'logic', type: 'string', description: 'AND | OR, default AND' },
    ],
    handles: ['true', 'false'],
  },
  {
    type: 'action-notification',
    description: 'Sends a push notification to the devices of the users; empty targets = every user.',
    fields: [
      { name: 'title', type: 'string', required: true, description: 'Title, templates allowed' },
      { name: 'body', type: 'string', description: 'Text, templates allowed' },
      { name: 'severity', type: 'string', description: 'info | warn | error | critical' },
      { name: 'image', type: 'string', description: 'Use {{snapshot.base64}} after an action-snapshot to attach the picture' },
    ],
  },
  {
    type: 'action-assistant',
    description:
      'Asks the assistant with a prompt built from the flow variables and sends the answer to one user as push, as a conversation, or only into {{assistant.answer}}. ' +
      'The assistant answers NO_REPLY when nothing is worth telling, then nothing is sent and {{assistant.replied}} is false.',
    fields: [
      { name: 'user', type: 'string', required: true, description: 'Username who receives the answer' },
      {
        name: 'prompt',
        type: 'string',
        required: true,
        description: 'Question or task, templates allowed, e.g. "Look at the picture: is this a delivery? {{event.types}}"',
      },
      { name: 'image', type: 'string', description: 'Use {{snapshot.base64}} after an action-snapshot to let the assistant see the picture' },
      { name: 'deliver', type: 'string', description: 'push (default) | thread | both | none' },
      { name: 'title', type: 'string', description: 'Push title, templates allowed, defaults to the flow name' },
    ],
  },
  {
    type: 'action-snapshot',
    description: 'Takes a picture of a camera and stores it in {{snapshot.base64}} for the following nodes.',
    fields: [
      { name: 'cameraId', type: 'string', required: true, description: 'Camera id, or {{event.cameraId}} for the camera that fired trigger-detection' },
      { name: 'forceNew', type: 'boolean', description: 'true = fresh frame instead of the cached one' },
    ],
  },
  {
    type: 'action-sensor',
    description: 'Sets properties of a writable sensor, for example a light, siren, lock or virtual switch.',
    fields: [
      { name: 'sensorId', type: 'string', required: true, description: 'Sensor id' },
      {
        name: 'properties',
        type: '{property: string, value: string}[]',
        required: true,
        description:
          'Command property and value as string, the value from commandValues of the sensor: an enum takes its number, ' +
          'e.g. [{"property":"on","value":"true"}] or [{"property":"targetState","value":"1"}]',
      },
    ],
  },
  {
    type: 'action-camera-control',
    description: 'Changes a camera setting, for example disabling it.',
    fields: [
      { name: 'cameraId', type: 'string', required: true, description: 'Camera id' },
      {
        name: 'properties',
        type: '{property: string, value: string}[]',
        required: true,
        description:
          'Setting path and value as string, e.g. [{"property":"disabled","value":"true"}]. Paths: disabled, detectionSettings.snooze, ' +
          'privacy.enabled, privacy.pauseRecording, recordingSettings.enabled, recordingSettings.mode (continuous | event | adhoc), ptzAutotrack.enabled',
      },
    ],
  },
  {
    type: 'action-record',
    description: 'Makes a camera record chosen qualities for a while, also those it does not record otherwise. The camera must have recording on.',
    fields: [
      { name: 'cameraId', type: 'string', required: true, description: 'Camera id' },
      { name: 'minutes', type: '{high?: number, mid?: number, low?: number}', required: true, description: 'Minutes per quality, e.g. {"high":10,"low":5}' },
      { name: 'lock', type: 'boolean', description: 'true keeps the recording past the retention' },
      { name: 'lockDays', type: 'number', description: 'Days the lock holds, 0 until it is lifted' },
    ],
  },
  {
    type: 'action-delay',
    description: 'Waits before the next node.',
    fields: [
      { name: 'duration', type: 'number', required: true, description: 'Amount' },
      { name: 'unit', type: 'string', required: true, description: 'seconds | minutes | hours' },
    ],
  },
  {
    type: 'action-http',
    description: 'Calls a URL.',
    fields: [
      { name: 'url', type: 'string', required: true, description: 'Full URL, templates allowed' },
      { name: 'method', type: 'string', description: 'GET | POST | PUT | PATCH | DELETE, default GET' },
      { name: 'body', type: 'string', description: 'Request body for POST and PUT' },
    ],
  },
  {
    type: 'action-variable',
    description:
      'Stores a value under a name. scope run: read with {{name}} in this run. automation: kept between runs, read with {{state.name}}. ' +
      'global: shared by all automations, read with {{global.name}}.',
    fields: [
      { name: 'variableName', type: 'string', required: true, description: 'Letters, digits and underscore only' },
      { name: 'value', type: 'string', description: 'Value or template, not needed for clear' },
      { name: 'operator', type: 'string', description: '= (set) | += (add) | -= (subtract) | clear (remove), default =' },
      { name: 'scope', type: 'string', description: 'run | automation | global, default run' },
      { name: 'ttlMs', type: 'number', description: 'With automation or global: forget the value after this many ms' },
    ],
  },
  {
    type: 'action-automation',
    description: 'Runs another automation from its manual trigger, or turns it on or off.',
    fields: [
      { name: 'automationId', type: 'string', required: true, description: 'Automation id from the automations list' },
      { name: 'mode', type: 'string', description: 'run | enable | disable, default run' },
      { name: 'wait', type: 'boolean', description: 'With run: wait until it finished and read its output as {{automation.output.<label>}}' },
      { name: 'inputs', type: '{key: string, value: string}[]', description: 'With run: values the other automation reads as {{input.<key>}}, templates allowed' },
    ],
  },
];

export const AUTOMATION_VARIABLES: Record<string, string[]> = {
  'trigger-detection': [
    '{{event.id}}',
    '{{event.type}}',
    '{{event.types}}',
    '{{event.label}}',
    '{{event.confidence}}',
    '{{event.state}}',
    '{{event.faces}}',
    '{{event.plates}}',
    '{{event.cameraId}}',
    '{{event.cameraName}}',
  ],
  'trigger-sensor': ['{{sensor.value}}', '{{sensor.previousValue}}', '{{sensor.property}}', '{{sensor.sensorType}}', '{{sensor.heldMs}}'],
  'trigger-sun': ['{{sun.event}}', '{{sun.time}}'],
  'trigger-manual': ['{{input.<key>}} when started by action-automation'],
  'condition-wait': ['{{wait.timedOut}}', '{{wait.value}}', '{{wait.label}}', '{{wait.cameraName}}', '{{wait.cameraId}}', '{{wait.faces}}', '{{wait.plates}}'],
  'action-variable': ['{{state.<name>}} with scope automation', '{{global.<name>}} with scope global'],
  'action-automation': ['{{automation.output.<label>}} with wait'],
  'trigger-system': [
    '{{system.pluginName}}',
    '{{system.cameraName}}',
    '{{system.cameraId}}',
    '{{system.title}}',
    '{{system.body}}',
    '{{system.tag}}',
    '{{system.type}}',
    '{{system.alertTitle}}',
    '{{system.eventId}}',
  ],
  'action-snapshot': ['{{snapshot.base64}}'],
};

export interface BuiltFlow {
  nodes: DBAutomationNode[];
  edges: DBAutomationEdge[];
}

export function buildFlow(nodes: FlowNodeInput[], edges: FlowEdgeInput[]): { flow: BuiltFlow } | { errors: string[] } {
  const errors: string[] = [];
  const known = new Map(AUTOMATION_CATALOG.map((node) => [node.type, node]));
  const ids = new Set<string>();

  if (!nodes.length) errors.push('An automation needs at least a trigger and one action.');

  for (const node of nodes) {
    if (!ID_PATTERN.test(node.id)) errors.push(`Node id "${node.id}" must be 1 to 64 letters, digits, "_" or "-".`);
    if (ids.has(node.id)) errors.push(`Node id "${node.id}" is used twice.`);
    ids.add(node.id);

    const spec = known.get(node.type);
    if (!spec) {
      errors.push(`Unknown node type "${node.type}". Call automation_catalog for the supported types.`);
      continue;
    }
    for (const field of spec.fields) {
      if (field.required && (node.data?.[field.name] === undefined || node.data[field.name] === '')) {
        errors.push(`Node "${node.id}" (${node.type}) is missing "${field.name}".`);
      }
    }
  }

  const triggers = nodes.filter((node) => node.type.startsWith('trigger-'));
  if (triggers.length !== 1) errors.push(`Exactly one trigger node is required, found ${triggers.length}.`);
  if (!nodes.some((node) => node.type.startsWith('action-'))) errors.push('At least one action node is required.');

  for (const edge of edges) {
    if (!ids.has(edge.source)) errors.push(`Edge source "${edge.source}" is not a node.`);
    if (!ids.has(edge.target)) errors.push(`Edge target "${edge.target}" is not a node.`);
    const source = nodes.find((node) => node.id === edge.source);
    const spec = source ? known.get(source.type) : undefined;
    if (spec?.handles && (!edge.sourceHandle || !spec.handles.includes(edge.sourceHandle))) {
      errors.push(`Edge from "${edge.source}" needs sourceHandle ${spec.handles.map((h) => `"${h}"`).join(' or ')}.`);
    }
    if (source && !spec?.handles && edge.sourceHandle) errors.push(`Edge from "${edge.source}" must not carry a sourceHandle.`);
    if (nodes.find((node) => node.id === edge.target)?.type.startsWith('trigger-')) errors.push(`Edge into "${edge.target}": a trigger has no input.`);
  }

  const reachable = new Set<string>();
  const queue = triggers.map((node) => node.id);
  while (queue.length) {
    const current = queue.shift()!;
    if (reachable.has(current)) continue;
    reachable.add(current);
    for (const edge of edges) if (edge.source === current) queue.push(edge.target);
  }
  for (const node of nodes) {
    if (!reachable.has(node.id) && !node.type.startsWith('trigger-')) errors.push(`Node "${node.id}" is not connected to the trigger.`);
  }

  if (errors.length) return { errors };

  const depth = new Map<string, number>();
  const order: string[] = [];
  const walk = [{ id: triggers[0].id, level: 0 }];
  while (walk.length) {
    const { id, level } = walk.shift()!;
    if (depth.has(id)) continue;
    depth.set(id, level);
    order.push(id);
    for (const edge of edges) if (edge.source === id) walk.push({ id: edge.target, level: level + 1 });
  }

  const perLevel = new Map<number, number>();
  const positioned: DBAutomationNode[] = order.map((id) => {
    const node = nodes.find((n) => n.id === id)!;
    const level = depth.get(id) ?? 0;
    const index = perLevel.get(level) ?? 0;
    perLevel.set(level, index + 1);
    return {
      id: node.id,
      type: node.type,
      position: { x: LAYOUT_X + index * LAYOUT_COLUMN, y: LAYOUT_Y + level * LAYOUT_ROW },
      data: { ...(node.data ?? {}), type: node.type },
    };
  });

  const builtEdges: DBAutomationEdge[] = edges.map((edge) => ({
    id: `e-${edge.source}-${edge.sourceHandle ?? 'out'}-${edge.target}`,
    source: edge.source,
    target: edge.target,
    ...(edge.sourceHandle ? { sourceHandle: edge.sourceHandle } : {}),
  }));

  return { flow: { nodes: positioned, edges: builtEdges } };
}

export function sensorValues(spec: SensorPropertySpec | undefined): unknown {
  if (!spec) return undefined;
  if (spec.choices?.length) return spec.choices.map(({ label, value }) => ({ label, value }));
  switch (spec.type) {
    case 'enum':
      return spec.values;
    case 'boolean':
      return 'true | false';
    case 'number':
      return { min: spec.min, max: spec.max, unit: spec.unit };
    case 'object':
      return spec.keys && { keys: spec.keys };
    default:
      return undefined;
  }
}

export function completeSensorNodes(nodes: FlowNodeInput[], findSensor: (id: string) => CatalogSensor | undefined): { nodes: FlowNodeInput[] } | { errors: string[] } {
  const errors: string[] = [];
  const completed = nodes.map((node) => {
    const sensorId = node.data?.sensorId;
    if (!['action-sensor', 'condition-sensorstate', 'trigger-sensor', 'condition-wait'].includes(node.type) || typeof sensorId !== 'string' || !sensorId) return node;

    const sensor = findSensor(sensorId);
    if (!sensor) {
      errors.push(`Node "${node.id}" (${node.type}): no sensor with id "${sensorId}", use an id from automation_catalog.`);
      return node;
    }

    const data: Record<string, unknown> = { ...node.data, sensorType: sensor.type };
    const writable = getWritableSensorProperties(sensor.type);
    const observable = getObservableSensorProperties(sensor.type);
    const fail = (message: string) => errors.push(`Node "${node.id}" (${node.type}): ${message}`);

    if (node.type === 'action-sensor') {
      const properties = objectList(data.properties);
      if (!properties.length) fail('properties needs at least one {property, value}.');
      data.properties = properties.map((entry) => ({
        property: text(entry.property),
        value: checkedValue(sensor, entry.property, entry.value, writable, fail),
      }));
    } else if (node.type === 'condition-sensorstate') {
      const conditions = objectList(data.conditions);
      if (!conditions.length) fail('conditions needs at least one {property, expectedValue}.');
      data.conditions = conditions.map((entry) => ({
        property: text(entry.property),
        expectedValue: checkedValue(sensor, entry.property, entry.expectedValue, observable, fail),
      }));
    } else if (node.type === 'condition-wait') {
      if (!observable.includes(text(data.property))) fail(`property ${JSON.stringify(data.property)} cannot be watched, use one of ${observable.join(', ')}.`);
    } else {
      const unwatchable = (Array.isArray(data.properties) ? data.properties : []).map(text).filter((property) => !observable.includes(property));
      if (unwatchable.length) fail(`${unwatchable.join(', ')} cannot be watched, use one of ${observable.join(', ')}.`);
    }
    return { ...node, data };
  });
  return errors.length ? { errors } : { nodes: completed };
}

export function completeDetectionNodes(
  nodes: FlowNodeInput[],
  findCamera: (idOrName: string) => { id: string } | undefined,
): { nodes: FlowNodeInput[] } | { errors: string[] } {
  const errors: string[] = [];
  const completed = nodes.map((node) => {
    if (node.type !== 'trigger-detection' && !(node.type === 'condition-wait' && node.data?.waitFor === 'detection')) return node;

    const data = withCameraList(node.data ?? {});
    const fail = (message: string) => errors.push(`Node "${node.id}" (${node.type}): ${message}`);

    data.cameraIds = (data.cameraIds as string[]).map((idOrName) => {
      const camera = findCamera(idOrName);
      if (!camera) fail(`no camera "${idOrName}", use an id from automation_catalog or leave cameraIds empty for every camera.`);
      return camera?.id ?? idOrName;
    });
    rejectUnknown(data.eventPhase, DETECTION_PHASES, 'eventPhase', fail);
    rejectUnknown(data.detectionLabels, DETECTION_KINDS, 'detectionLabels', fail);
    rejectUnknown(data.audioLabels, BASE_AUDIO_LABELS, 'audioLabels', fail);

    const confidence = data.confidenceThreshold;
    if (confidence !== undefined && (typeof confidence !== 'number' || confidence < 0 || confidence > 1)) {
      fail(`confidenceThreshold ${JSON.stringify(confidence)} must be a number from 0 to 1, 0.7 means 70 %.`);
    }
    return { ...node, data };
  });
  return errors.length ? { errors } : { nodes: completed };
}

export function newNodeId(): string {
  return randomBytes(6).toString('hex');
}

function rejectUnknown(value: unknown, allowed: readonly string[], field: string, fail: (message: string) => void): void {
  if (value === undefined) return;
  const entries = Array.isArray(value) ? value : [value];
  const unknown = entries.filter((entry) => typeof entry !== 'string' || !allowed.includes(entry));
  if (!Array.isArray(value) || unknown.length) fail(`${field} takes a list of ${allowed.join(', ')}, not ${JSON.stringify(value)}.`);
}

function text(value: unknown): string {
  if (typeof value === 'object' && value !== null) return JSON.stringify(value);
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value).trim() : '';
}

function objectList(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null) : [];
}

function checkedValue(sensor: CatalogSensor, property: unknown, value: unknown, allowed: string[], fail: (message: string) => void): string {
  const raw = text(value);
  const name = text(property);
  if (!allowed.includes(name)) {
    fail(`"${name}" is not one of ${allowed.join(', ')}.`);
    return raw;
  }
  if (TEMPLATE.test(raw)) return raw;

  const spec = sensorPropertySpec(sensor, name);
  const wire = spec ? wireValue(spec, raw) : raw;
  if (wire === undefined) fail(`"${raw}" does not fit ${name}, it takes ${JSON.stringify(sensorValues(spec))}.`);
  return wire ?? raw;
}

function wireValue(spec: SensorPropertySpec, raw: string): string | undefined {
  const lower = raw.toLowerCase();
  if (spec.choices?.length) {
    const choice = spec.choices.find(({ label, value }) => String(value) === raw || label.toLowerCase() === lower);
    return choice && String(choice.value);
  }
  switch (spec.type) {
    case 'enum': {
      const entry = Object.entries(spec.values ?? {}).find(([key, value]) => String(value) === raw || key.toLowerCase() === lower);
      return entry && String(entry[1]);
    }
    case 'boolean':
      return lower === 'true' || lower === 'false' ? lower : undefined;
    case 'number':
      return raw !== '' && Number.isFinite(Number(raw)) ? raw : undefined;
    default:
      return raw;
  }
}
