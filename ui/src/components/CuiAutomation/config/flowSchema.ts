import { getObservableSensorProperties, getSensorPropertySpec } from '@shared/types';

import { sensorPropertyLabelKey, sensorValueKey } from '@/common/sensorDisplay.js';

import type { ReactiveSensor } from '@camera.ui/browser';
import type { InterfaceKey } from '@camera.ui/locales/interface';
import type { SensorPropertySpec } from '@camera.ui/sdk';
import type { ComputedRef, Ref } from 'vue';
import type { AutomationFlow, AutomationNodeData } from '../types.js';

export type FlowValueType = 'boolean' | 'number' | 'string' | 'enum' | 'object';

export interface FlowVariableValue {
  value: string;
  labelKey?: string;
  label?: string;
}

export type SensorSpecsLookup = (sensorId: string) => Readonly<Record<string, SensorPropertySpec>> | undefined;

export interface FlowVariable {
  template: string;
  labelKey?: InterfaceKey;
  label?: string;
  valueType: FlowValueType;
  values?: FlowVariableValue[];
  sourceNodeId: string;
  sourceType: string;
}

interface RawNode {
  id: string;
  type?: string;
  data?: Record<string, unknown>;
}

interface RawEdge {
  source: string;
  target: string;
}

export const VARIABLE_PREFIX: Record<string, string> = { run: '', automation: 'state.', global: 'global.' };

export function getFlowVariables(flow: AutomationFlow | null, nodeId: string, specsOf?: SensorSpecsLookup): FlowVariable[] {
  if (!flow) return [];

  const variables: FlowVariable[] = [];
  const seen = new Set<string>();
  const visited = new Set<string>();
  collect(flow, nodeId, variables, seen, visited, specsOf);
  return variables;
}

export function findFlowVariable(flow: AutomationFlow | null, nodeId: string, template: string, specsOf?: SensorSpecsLookup): FlowVariable | undefined {
  const trimmed = (template ?? '').trim();
  if (!trimmed) return undefined;
  return getFlowVariables(flow, nodeId, specsOf).find((v) => v.template === trimmed);
}

export interface FlowVariableOption {
  label: string;
  value: string;
}

export function useFlowVariables(nodeId: MaybeRefOrGetter<string>): {
  variables: ComputedRef<FlowVariable[]>;
  options: ComputedRef<FlowVariableOption[]>;
} {
  const store = useAutomationsStore();
  const { t } = useI18n();

  const variables = computed(() => getFlowVariables(store.draft as AutomationFlow | null, toValue(nodeId)));
  const options = computed(() =>
    variables.value.map((v) => ({
      label: v.labelKey ? t(v.labelKey) : (v.label ?? v.template),
      value: v.template,
    })),
  );

  return { variables, options };
}

export function sensorSpecsLookup(sensors: Ref<readonly ReactiveSensor[]>): SensorSpecsLookup {
  return (sensorId) => sensors.value.find((sensor) => sensor.id === sensorId)?.propertySpecs.value;
}

export function flowValueOptions(variable: FlowVariable | undefined, t: (key: string) => string): FlowVariableOption[] {
  if (!variable?.values) return [];
  return variable.values.map((v) => ({
    label: v.label ? `${v.label} (${v.value})` : v.labelKey ? `${t(v.labelKey)} (${v.value})` : v.value,
    value: v.value,
  }));
}

function collect(flow: AutomationFlow, nodeId: string, variables: FlowVariable[], seen: Set<string>, visited: Set<string>, specsOf?: SensorSpecsLookup): void {
  if (visited.has(nodeId)) return;
  visited.add(nodeId);

  const edges = flow.edges as unknown as RawEdge[];
  const nodes = flow.nodes as unknown as RawNode[];

  for (const edge of edges) {
    if (edge.target !== nodeId) continue;
    const source = nodes.find((n) => n.id === edge.source);
    if (!source?.type) continue;

    const produced = producersFor(source, specsOf);
    const alias = typeof source.data?.alias === 'string' ? source.data.alias : undefined;
    for (const variable of produced) {
      if (alias) {
        const aliased = { ...variable, template: variable.template.replace('{{', `{{${alias}.`), label: `${alias}: ${variable.label ?? ''}`.trim() };
        if (!seen.has(aliased.template)) {
          seen.add(aliased.template);
          variables.push(aliased);
        }
      }
      if (!seen.has(variable.template)) {
        seen.add(variable.template);
        variables.push(variable);
      }
    }

    collect(flow, edge.source, variables, seen, visited, specsOf);
  }
}

function producersFor(node: RawNode, specsOf?: SensorSpecsLookup): FlowVariable[] {
  const data = (node.data ?? {}) as Partial<AutomationNodeData> & Record<string, unknown>;
  const out: FlowVariable[] = [];
  const add = (template: string, valueType: FlowValueType, labelKey: InterfaceKey, values?: FlowVariableValue[], label?: string) => {
    out.push({
      template,
      valueType,
      labelKey,
      sourceNodeId: node.id,
      sourceType: node.type ?? '',
      ...(values && values.length > 0 ? { values } : {}),
      ...(label ? { label } : {}),
    });
  };

  switch (node.type) {
    case 'trigger-detection': {
      const labels = ((data.detectionLabels as string[]) ?? []).map((l) => ({ value: l }));
      add('{{event.type}}', 'enum', 'automation_variables.name.event_type', labels);
      add('{{event.types}}', 'string', 'automation_variables.name.event_types');
      add('{{event.label}}', 'string', 'automation_variables.name.detection_label', labels);
      add('{{event.confidence}}', 'number', 'automation_variables.name.confidence');
      add('{{event.state}}', 'enum', 'automation_variables.name.event_state', [
        { value: 'active', labelKey: 'automation_variables.value.active' },
        { value: 'ended', labelKey: 'automation_variables.value.ended' },
      ]);
      add('{{event.cameraId}}', 'string', 'automation_variables.name.camera_id');
      add('{{event.cameraName}}', 'string', 'automation_variables.name.camera_name');
      add(
        '{{event.faces}}',
        'string',
        'automation_variables.name.faces',
        ((data.faceFilter as string[]) ?? []).map((f) => ({ value: f })),
      );
      add(
        '{{event.plates}}',
        'string',
        'automation_variables.name.plates',
        ((data.licensePlateFilter as string[]) ?? []).map((p) => ({ value: p })),
      );
      add('{{event.id}}', 'string', 'automation_variables.name.event_id');
      break;
    }

    case 'trigger-sensor': {
      const sensorType = String(data.sensorType ?? '');
      const watched = ((data.properties as string[]) ?? []).length > 0 ? (data.properties as string[]) : getObservableSensorProperties(sensorType);
      const sensorSpecs = specsOf?.(String(data.sensorId ?? ''));
      const specFor = (property: string) => sensorSpecs?.[property] ?? getSensorPropertySpec(sensorType, property);
      const specs = watched.map(specFor).filter((s): s is SensorPropertySpec => !!s);

      add('{{sensor.value}}', unionValueType(specs), 'automation_variables.name.sensor_value', sensorValueSuggestions(sensorType, specs));
      add('{{sensor.previousValue}}', unionValueType(specs), 'automation_variables.name.previous_value');
      // object values are seeded as scalar paths (sensor.value.pan) at run time
      for (const property of watched) {
        for (const key of specFor(property)?.keys ?? []) {
          out.push({
            template: `{{sensor.value.${key}}}`,
            valueType: 'number',
            label: `${property}.${key}`,
            sourceNodeId: node.id,
            sourceType: node.type,
          });
        }
      }
      add(
        '{{sensor.property}}',
        'enum',
        'automation_variables.name.changed_property',
        watched.map((p) => ({ value: p, labelKey: sensorPropertyLabelKey(sensorType, p) })),
      );
      add('{{sensor.sensorType}}', 'string', 'automation_variables.name.sensor_type');
      add('{{sensor.sensorId}}', 'string', 'automation_variables.name.sensor_id');
      add('{{sensor.assignedCameraIds}}', 'string', 'automation_variables.name.assigned_cameras');
      if (data.forMs) add('{{sensor.heldMs}}', 'number', 'automation_variables.name.held_for');
      break;
    }

    case 'trigger-sun':
      add(
        '{{sun.event}}',
        'enum',
        'automation_variables.name.sun_event',
        ['dawn', 'sunrise', 'sunset', 'dusk'].map((event) => ({ value: event, labelKey: `automation_triggers.sun.${event}` })),
      );
      add('{{sun.time}}', 'string', 'automation_variables.name.sun_time');
      break;

    case 'condition-wait':
      add('{{wait.timedOut}}', 'boolean', 'automation_variables.name.wait_timed_out', [{ value: 'true' }, { value: 'false' }]);
      if (data.waitFor === 'detection') {
        add('{{wait.label}}', 'string', 'automation_variables.name.detection_label');
        add('{{wait.confidence}}', 'number', 'automation_variables.name.confidence');
        add('{{wait.cameraId}}', 'string', 'automation_variables.name.camera_id');
        add('{{wait.cameraName}}', 'string', 'automation_variables.name.camera_name');
        add('{{wait.faces}}', 'string', 'automation_variables.name.faces');
        add('{{wait.plates}}', 'string', 'automation_variables.name.plates');
        add('{{wait.eventId}}', 'string', 'automation_variables.name.event_id');
      } else {
        add('{{wait.value}}', 'string', 'automation_variables.name.wait_value');
      }
      break;

    case 'action-automation':
      if ((data.mode ?? 'run') === 'run' && data.wait) add('{{automation.output}}', 'object', 'automation_variables.name.automation_output');
      break;

    case 'trigger-webhook':
      add('{{webhook.body}}', 'string', 'automation_variables.name.webhook_body');
      add('{{webhook.data}}', 'string', 'automation_variables.name.webhook_data');
      add(
        '{{webhook.method}}',
        'enum',
        'automation_variables.name.webhook_method',
        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ value: m })),
      );
      add('{{webhook.headers}}', 'object', 'automation_variables.name.webhook_headers');
      break;

    case 'trigger-mqtt': {
      const topic = typeof data.topic === 'string' && data.topic ? [{ value: data.topic }] : undefined;
      add('{{mqtt.topic}}', 'string', 'automations.step.mqtt_topic', topic);
      add('{{mqtt.payload}}', 'string', 'automations.step.mqtt_payload');
      break;
    }

    case 'trigger-geofence': {
      const eventFilter = (data.event as string) ?? 'both';
      const events = eventFilter === 'both' ? ['enter', 'leave'] : [eventFilter];
      add(
        '{{geo.event}}',
        'enum',
        'automation_variables.name.geofence_event',
        events.map((e) => ({ value: e, labelKey: `automation_variables.value.${e}` })),
      );
      add(
        '{{geo.user}}',
        'enum',
        'common.field.user',
        ((data.users as string[]) ?? []).map((u) => ({ value: u })),
      );
      add(
        '{{geo.zone}}',
        'string',
        'automation_variables.name.geofence_zone',
        typeof data.zoneName === 'string' && data.zoneName ? [{ value: data.zoneName }] : undefined,
      );
      add('{{geo.lat}}', 'number', 'common.field.latitude');
      add('{{geo.lon}}', 'number', 'common.field.longitude');
      add('{{geo.distance}}', 'number', 'automation_variables.name.geofence_distance');
      break;
    }

    case 'trigger-system':
      add(
        '{{system.eventType}}',
        'enum',
        'automation_variables.name.event_type',
        typeof data.eventType === 'string' && data.eventType ? [{ value: data.eventType }] : undefined,
      );
      add('{{system.cameraId}}', 'string', 'automation_variables.name.camera_id');
      add('{{system.cameraName}}', 'string', 'automation_variables.name.camera_name');
      add('{{system.pluginName}}', 'string', 'automation_variables.name.plugin_name');
      add('{{system.pluginId}}', 'string', 'automation_variables.name.plugin_id');
      add('{{system.status}}', 'string', 'common.field.status');
      add('{{system.property}}', 'string', 'automation_variables.name.property');
      add('{{system.sensorId}}', 'string', 'automation_variables.name.sensor_id');
      add('{{system.sensorType}}', 'string', 'automation_variables.name.sensor_type');
      add('{{system.sensorName}}', 'string', 'automation_variables.name.sensor_name');
      break;

    case 'action-snapshot':
      add('{{snapshot}}', 'string', 'automation_variables.name.snapshot_base64');
      add('{{snapshot.base64}}', 'string', 'automation_variables.name.snapshot_data_uri');
      break;

    case 'action-assistant':
      add('{{assistant.answer}}', 'string', 'automation_variables.name.assistant_answer');
      add('{{assistant.replied}}', 'boolean', 'automation_variables.name.assistant_replied');
      break;

    case 'action-http':
      add('{{http.status}}', 'number', 'automation_variables.name.http_status');
      add('{{http.body}}', 'string', 'automation_variables.name.http_body');
      add('{{http.base64}}', 'string', 'automation_variables.name.http_data_uri');
      add('{{http.json}}', 'object', 'automation_variables.name.http_json');
      break;

    case 'action-plugin':
      add('{{plugin.detected}}', 'boolean', 'automation_variables.name.plugin_detected', [{ value: 'true' }, { value: 'false' }]);
      add('{{plugin.labels}}', 'string', 'automation_variables.name.plugin_labels');
      add('{{plugin.detections}}', 'object', 'automation_variables.name.plugin_detections');
      add('{{plugin.result}}', 'object', 'automation_variables.name.plugin_result');
      add('{{plugin.durationMs}}', 'number', 'automation_variables.name.plugin_duration');
      break;

    case 'action-camera-control':
    case 'action-record':
      add('{{camera.id}}', 'string', 'automation_variables.name.camera_id');
      add('{{camera.name}}', 'string', 'automation_variables.name.camera_name');
      break;

    case 'action-image-input': {
      const name = typeof data.variableName === 'string' && data.variableName ? data.variableName : 'image';
      out.push({ template: `{{${name}}}`, valueType: 'string', label: name, sourceNodeId: node.id, sourceType: node.type });
      out.push({ template: `{{${name}.width}}`, valueType: 'number', label: `${name}.width`, sourceNodeId: node.id, sourceType: node.type });
      out.push({ template: `{{${name}.height}}`, valueType: 'number', label: `${name}.height`, sourceNodeId: node.id, sourceType: node.type });
      break;
    }

    case 'action-variable':
      if (typeof data.variableName === 'string' && data.variableName && data.operator !== 'clear') {
        const name = `${VARIABLE_PREFIX[String(data.scope ?? 'run')] ?? ''}${data.variableName}`;
        out.push({ template: `{{${name}}}`, valueType: 'string', label: name, sourceNodeId: node.id, sourceType: node.type });
      }
      break;
  }

  // repeat.index/iteration stay per-iteration only in sequential mode
  if (typeof data.repeat === 'number' && data.repeat > 1) {
    const concurrent = typeof data.repeatConcurrency === 'number' && data.repeatConcurrency > 1;
    if (!concurrent) {
      add('{{repeat.index}}', 'number', 'automation_variables.name.repeat_index');
      add('{{repeat.iteration}}', 'number', 'automation_variables.name.repeat_iteration');
    }
    add('{{repeat.total}}', 'number', 'automation_variables.name.repeat_total');
    add('{{repeat.totalCalls}}', 'number', 'automation_variables.name.repeat_total_calls');
    add('{{repeat.elapsedMs}}', 'number', 'automation_variables.name.elapsed_milliseconds');
    add('{{repeat.elapsedSec}}', 'number', 'automation_variables.name.elapsed_seconds');
  }

  const isAction = (node.type ?? '').startsWith('action-');
  if (isAction) {
    add('{{previous.success}}', 'boolean', 'automation_variables.name.previous_success', [{ value: 'true' }, { value: 'false' }]);
    add('{{previous.result}}', 'string', 'automation_variables.name.previous_result');
  }

  return out;
}

function unionValueType(specs: SensorPropertySpec[]): FlowValueType {
  const types = new Set(specs.map((s) => s.type));
  if (types.size === 1) return [...types][0] as FlowValueType;
  return 'string';
}

function sensorValueSuggestions(sensorType: string, specs: SensorPropertySpec[]): FlowVariableValue[] {
  const values: FlowVariableValue[] = [];
  const seen = new Set<string>();
  const push = (value: string, labelKey?: string, label?: string) => {
    if (seen.has(value)) return;
    seen.add(value);
    values.push({ value, ...(labelKey ? { labelKey } : {}), ...(label ? { label } : {}) });
  };

  for (const spec of specs) {
    if (spec.choices) {
      for (const choice of spec.choices) push(String(choice.value), undefined, choice.label);
    } else if (spec.type === 'boolean') {
      push('true');
      push('false');
    } else if (spec.type === 'enum' && spec.values) {
      for (const [name, wire] of Object.entries(spec.values)) {
        push(String(wire), sensorValueKey(sensorType, spec, name));
      }
    }
  }

  return values;
}
