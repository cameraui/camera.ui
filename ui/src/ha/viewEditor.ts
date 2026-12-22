import { haProxyPath } from '@/connection/modes/ha.js';
import { APPEARANCE_FIELD, editorEntryId, serverLabel } from './editorForm.js';
import { entryIds } from './types.js';

import type { HaForm } from './editorForm.js';
import type { HaViewCardConfig, HomeAssistant } from './types.js';

interface ViewOption {
  value: string;
  label: string;
}

const LABELS: Record<string, string> = {
  entry: 'camera.ui server',
  view: 'camera.ui view',
  rearrange: 'Rearrange button',
  activity_mode: 'Activity mode',
  appearance: 'Appearance',
};

const ACTIVITY_MODES: ViewOption[] = [
  { value: 'per-camera', label: 'Per Camera' },
  { value: 'always-on', label: 'Always On' },
  { value: 'activity', label: 'Activity' },
  { value: 'standby', label: 'Standby' },
];

class CameraUiViewCardEditor extends HTMLElement {
  private config: HaViewCardConfig | null = null;
  private hassValue: HomeAssistant | null = null;
  private form: HaForm | null = null;
  private options: ViewOption[] = [];
  private loadedFor: string | null = null;

  public setConfig(config: HaViewCardConfig): void {
    this.config = { ...config };
    this.render();
    this.loadViews();
  }

  public set hass(hass: HomeAssistant) {
    this.hassValue = hass;
    this.render();
    this.loadViews();
  }

  public get hass(): HomeAssistant | null {
    return this.hassValue;
  }

  public connectedCallback(): void {
    if (!this.form) {
      const form = document.createElement('ha-form') as HaForm;
      form.addEventListener('value-changed', (event) => {
        const value = (event as CustomEvent<{ value: Partial<HaViewCardConfig> }>).detail.value;
        this.config = { ...(this.config ?? { type: 'custom:cameraui-view-card' }), ...value };
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this.config }, bubbles: true, composed: true }));
      });
      this.form = form;
      this.append(form);
    }
    this.render();
  }

  private async loadViews(): Promise<void> {
    const hass = this.hassValue;
    if (!hass) return;
    const entryId = editorEntryId(hass, this.config);
    if (!entryId || this.loadedFor === entryId) return;
    this.loadedFor = entryId;
    try {
      const me = (await (await hass.fetchWithAuth(`${haProxyPath(entryId)}/api/auth/me`)).json()) as { username?: string };
      if (!me.username) return;
      const res = await hass.fetchWithAuth(`${haProxyPath(entryId)}/api/users/${encodeURIComponent(me.username)}/preferences/camview/views?page=1&pageSize=-1`);
      const data = (await res.json()) as { result?: { _id: string; name: string }[] };
      this.options = (data.result ?? []).map((view) => ({ value: view._id, label: view.name }));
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
      { name: 'view', required: true, selector: { select: { mode: 'dropdown', options: this.options } } },
      { name: 'rearrange', selector: { boolean: {} } },
      { name: 'activity_mode', selector: { select: { mode: 'dropdown', options: ACTIVITY_MODES } } },
      APPEARANCE_FIELD,
    ];
    this.form.data = { rearrange: true, activity_mode: 'per-camera', appearance: 'default', ...this.config };
    this.form.computeLabel = (schema) => LABELS[schema.name] ?? schema.name;
  }
}

if (!customElements.get('cameraui-view-card-editor')) customElements.define('cameraui-view-card-editor', CameraUiViewCardEditor);
