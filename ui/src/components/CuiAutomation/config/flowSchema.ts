import { getObservableSensorProperties, getSensorPropertySpec } from '@shared/types';

import { sensorPropertyLabelKey } from '@/common/sensorDisplay.js';

import type { ReactiveSensor } from '@camera.ui/browser';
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
  labelKey?: string;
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
      label: v.labelKey ? t(`components.automation_nodes.${v.labelKey}`) : (v.label ?? v.template),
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
    label: v.label ? `${v.label} (${v.value})` : v.labelKey ? `${t(`components.automation_nodes.${v.labelKey}`)} (${v.value})` : v.value,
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
  const add = (template: string, valueType: FlowValueType, labelKey: string, values?: FlowVariableValue[], label?: string) => {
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
      add('{{event.type}}', 'enum', 'variable_event_type', labels);
      add('{{event.types}}', 'string', 'variable_event_types');
      add('{{event.label}}', 'string', 'variable_event_label', labels);
      add('{{event.confidence}}', 'number', 'variable_event_confidence');
      add('{{event.state}}', 'enum', 'variable_event_state', [
        { value: 'active', labelKey: 'variable_value_active' },
        { value: 'ended', labelKey: 'variable_value_ended' },
      ]);
      add('{{event.cameraId}}', 'string', 'variable_event_camera');
      add('{{event.cameraName}}', 'string', 'variable_event_camera_name');
      add(
        '{{event.faces}}',
        'string',
        'variable_event_faces',
        ((data.faceFilter as string[]) ?? []).map((f) => ({ value: f })),
      );
      add(
        '{{event.plates}}',
        'string',
        'variable_event_plates',
        ((data.licensePlateFilter as string[]) ?? []).map((p) => ({ value: p })),
      );
      add('{{event.id}}', 'string', 'variable_event_id');
      break;
    }

    case 'trigger-sensor': {
      const sensorType = String(data.sensorType ?? '');
      const watched = ((data.properties as string[]) ?? []).length > 0 ? (data.properties as string[]) : getObservableSensorProperties(sensorType);
      const sensorSpecs = specsOf?.(String(data.sensorId ?? ''));
      const specFor = (property: string) => sensorSpecs?.[property] ?? getSensorPropertySpec(sensorType, property);
      const specs = watched.map(specFor).filter((s): s is SensorPropertySpec => !!s);

      add('{{sensor.value}}', unionValueType(specs), 'variable_sensor_value', sensorValueSuggestions(sensorType, specs));
      add('{{sensor.previousValue}}', unionValueType(specs), 'variable_sensor_previous_value');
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
        'variable_sensor_property',
        watched.map((p) => ({ value: p, labelKey: sensorPropertyLabelKey(sensorType, p) })),
      );
      add('{{sensor.sensorType}}', 'string', 'variable_sensor_type');
      add('{{sensor.sensorId}}', 'string', 'variable_sensor_id');
      add('{{sensor.assignedCameraIds}}', 'string', 'variable_sensor_cameras');
      if (data.forMs) add('{{sensor.heldMs}}', 'number', 'variable_sensor_held_ms');
      break;
    }

    case 'trigger-sun':
      add(
        '{{sun.event}}',
        'enum',
        'variable_sun_event',
        ['dawn', 'sunrise', 'sunset', 'dusk'].map((event) => ({ value: event, labelKey: `sun_${event}` })),
      );
      add('{{sun.time}}', 'string', 'variable_sun_time');
      break;

    case 'condition-wait':
      add('{{wait.timedOut}}', 'boolean', 'variable_wait_timed_out', [{ value: 'true' }, { value: 'false' }]);
      if (data.waitFor === 'detection') {
        add('{{wait.label}}', 'string', 'variable_event_label');
        add('{{wait.confidence}}', 'number', 'variable_event_confidence');
        add('{{wait.cameraId}}', 'string', 'variable_event_camera');
        add('{{wait.cameraName}}', 'string', 'variable_event_camera_name');
        add('{{wait.faces}}', 'string', 'variable_event_faces');
        add('{{wait.plates}}', 'string', 'variable_event_plates');
        add('{{wait.eventId}}', 'string', 'variable_event_id');
      } else {
        add('{{wait.value}}', 'string', 'variable_wait_value');
      }
      break;

    case 'action-automation':
      if (data.mode === 'run' && data.wait) add('{{automation.output}}', 'object', 'variable_automation_output');
      break;

    case 'trigger-webhook':
      add('{{webhook.body}}', 'string', 'variable_webhook_body');
      add('{{webhook.data}}', 'string', 'variable_webhook_data');
      add(
        '{{webhook.method}}',
        'enum',
        'variable_webhook_method',
        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ value: m })),
      );
      add('{{webhook.headers}}', 'object', 'variable_webhook_headers');
      break;

    case 'trigger-mqtt': {
      const topic = typeof data.topic === 'string' && data.topic ? [{ value: data.topic }] : undefined;
      add('{{mqtt.topic}}', 'string', 'variable_mqtt_topic', topic);
      add('{{mqtt.payload}}', 'string', 'variable_mqtt_payload');
      break;
    }

    case 'trigger-geofence': {
      const eventFilter = (data.event as string) ?? 'both';
      const events = eventFilter === 'both' ? ['enter', 'leave'] : [eventFilter];
      add(
        '{{geo.event}}',
        'enum',
        'variable_geo_event',
        events.map((e) => ({ value: e, labelKey: `variable_value_${e}` })),
      );
      add(
        '{{geo.user}}',
        'enum',
        'variable_geo_user',
        ((data.users as string[]) ?? []).map((u) => ({ value: u })),
      );
      add('{{geo.zone}}', 'string', 'variable_geo_zone', typeof data.zoneName === 'string' && data.zoneName ? [{ value: data.zoneName }] : undefined);
      add('{{geo.lat}}', 'number', 'variable_geo_lat');
      add('{{geo.lon}}', 'number', 'variable_geo_lon');
      add('{{geo.distance}}', 'number', 'variable_geo_distance');
      break;
    }

    case 'trigger-system':
      add('{{system.eventType}}', 'enum', 'variable_system_event_type', typeof data.eventType === 'string' && data.eventType ? [{ value: data.eventType }] : undefined);
      add('{{system.cameraId}}', 'string', 'variable_system_camera_id');
      add('{{system.cameraName}}', 'string', 'variable_system_camera_name');
      add('{{system.pluginName}}', 'string', 'variable_system_plugin_name');
      add('{{system.pluginId}}', 'string', 'variable_system_plugin_id');
      add('{{system.status}}', 'string', 'variable_system_status');
      add('{{system.property}}', 'string', 'variable_system_property');
      add('{{system.sensorId}}', 'string', 'variable_system_sensor_id');
      add('{{system.sensorType}}', 'string', 'variable_system_sensor_type');
      add('{{system.sensorName}}', 'string', 'variable_system_sensor_name');
      break;

    case 'action-snapshot':
      add('{{snapshot}}', 'string', 'variable_snapshot');
      add('{{snapshot.base64}}', 'string', 'variable_snapshot_data_uri');
      break;

    case 'action-assistant':
      add('{{assistant.answer}}', 'string', 'variable_assistant_answer');
      add('{{assistant.replied}}', 'boolean', 'variable_assistant_replied');
      break;

    case 'action-http':
      add('{{http.status}}', 'number', 'variable_http_status');
      add('{{http.body}}', 'string', 'variable_http_body');
      add('{{http.base64}}', 'string', 'variable_http_base64');
      add('{{http.json}}', 'object', 'variable_http_json');
      break;

    case 'action-plugin':
      add('{{plugin.detected}}', 'boolean', 'variable_plugin_detected', [{ value: 'true' }, { value: 'false' }]);
      add('{{plugin.labels}}', 'string', 'variable_plugin_labels');
      add('{{plugin.detections}}', 'object', 'variable_plugin_detections');
      add('{{plugin.result}}', 'object', 'variable_plugin_result');
      add('{{plugin.durationMs}}', 'number', 'variable_plugin_duration');
      break;

    case 'action-camera-control':
    case 'action-record':
      add('{{camera.id}}', 'string', 'variable_camera_id');
      add('{{camera.name}}', 'string', 'variable_camera_name');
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
      add('{{repeat.index}}', 'number', 'variable_repeat_index');
      add('{{repeat.iteration}}', 'number', 'variable_repeat_iteration');
    }
    add('{{repeat.total}}', 'number', 'variable_repeat_total');
    add('{{repeat.totalCalls}}', 'number', 'variable_repeat_total_calls');
    add('{{repeat.elapsedMs}}', 'number', 'variable_repeat_elapsed_ms');
    add('{{repeat.elapsedSec}}', 'number', 'variable_repeat_elapsed_sec');
  }

  const isAction = (node.type ?? '').startsWith('action-');
  if (isAction) {
    add('{{previous.success}}', 'boolean', 'variable_previous_success', [{ value: 'true' }, { value: 'false' }]);
    add('{{previous.result}}', 'string', 'variable_previous_result');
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
        push(String(wire), `${sensorType}_state_${name}`);
      }
    }
  }

  return values;
}
