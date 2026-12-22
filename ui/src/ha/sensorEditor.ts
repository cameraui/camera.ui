import { hasSensorTile } from '@/components/CuiSensorTile/tiles.js';
import { haProxyPath } from '@/connection/modes/ha.js';
import { APPEARANCE_FIELD, editorEntryId, serverLabel } from './editorForm.js';
import { entryIds } from './types.js';

import type { HaForm } from './editorForm.js';
import type { HaSensorCardConfig, HomeAssistant } from './types.js';

interface SensorOption {
  value: string;
  label: string;
}

interface ListedSensor {
  id: string;
  type: string;
  displayName: string;
  room?: string;
}

const LABELS: Record<string, string> = { entry: 'camera.ui server', sensor: 'camera.ui sensor', size: 'Size', appearance: 'Appearance' };

const SIZES: SensorOption[] = [
  { value: 'auto', label: 'Follow the card size' },
  { value: 'mini', label: 'Icon' },
  { value: 'small', label: 'Row' },
  { value: 'medium', label: 'Tile' },
  { value: 'widget', label: 'Widget' },
  { value: 'large', label: 'Large' },
];

class CameraUiSensorCardEditor extends HTMLElement {
  private config: HaSensorCardConfig | null = null;
  private hassValue: HomeAssistant | null = null;
  private form: HaForm | null = null;
  private options: SensorOption[] = [];
  private loadedFor: string | null = null;

  public setConfig(config: HaSensorCardConfig): void {
    this.config = { ...config };
    this.render();
    this.loadSensors();
  }

  public set hass(hass: HomeAssistant) {
    this.hassValue = hass;
    this.render();
    this.loadSensors();
  }

  public get hass(): HomeAssistant | null {
    return this.hassValue;
  }

  public connectedCallback(): void {
    if (!this.form) {
      const form = document.createElement('ha-form') as HaForm;
      form.addEventListener('value-changed', (event) => {
        const value = (event as CustomEvent<{ value: Partial<HaSensorCardConfig> }>).detail.value;
        this.config = { ...(this.config ?? { type: 'custom:cameraui-sensor-card' }), ...value };
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this.config }, bubbles: true, composed: true }));
        this.loadSensors();
      });
      this.form = form;
      this.append(form);
    }
    this.render();
  }

  private async loadSensors(): Promise<void> {
    const hass = this.hassValue;
    if (!hass) return;
    const entryId = editorEntryId(hass, this.config);
    if (!entryId || this.loadedFor === entryId) return;
    this.loadedFor = entryId;
    try {
      const res = await hass.fetchWithAuth(`${haProxyPath(entryId)}/api/sensors`);
      const data = (await res.json()) as { sensors?: ListedSensor[] };
      this.options = (data.sensors ?? [])
        .filter((sensor) => hasSensorTile(sensor.type))
        .map((sensor) => ({ value: sensor.id, label: sensor.room ? `${sensor.displayName} (${sensor.room})` : sensor.displayName }))
        .sort((a, b) => a.label.localeCompare(b.label));
    } catch {
      this.loadedFor = null;
    }
    this.render();
  }

  private render(): void {
    if (!this.form) return;
    this.form.hass = this.hassValue;
    const servers = this.hassValue ? entryIds(this.hassValue) : [];
    this.form.schema = [
      ...(servers.length > 1
        ? [{ name: 'entry', selector: { select: { mode: 'dropdown', options: servers.map((id) => ({ value: id, label: serverLabel(this.hassValue, id) })) } } }]
        : []),
      { name: 'sensor', required: true, selector: { select: { mode: 'dropdown', options: this.options } } },
      { name: 'size', selector: { select: { mode: 'dropdown', options: SIZES } } },
      APPEARANCE_FIELD,
    ];
    this.form.data = { size: 'auto', appearance: 'default', ...this.config };
    this.form.computeLabel = (schema) => LABELS[schema.name] ?? schema.name;
  }
}

if (!customElements.get('cameraui-sensor-card-editor')) customElements.define('cameraui-sensor-card-editor', CameraUiSensorCardEditor);
