import { cameraAttributes, cameraEntities, entryIdFromPanels } from './types.js';

import type { HomeAssistant } from './types.js';

export interface HaForm extends HTMLElement {
  hass?: HomeAssistant | null;
  schema?: unknown[];
  data?: unknown;
  computeLabel?: (schema: { name: string }) => string;
}

export const APPEARANCE_FIELD = {
  name: 'appearance',
  selector: {
    select: {
      mode: 'dropdown',
      options: [
        { value: 'default', label: 'Standard' },
        { value: 'glass', label: 'Glass' },
      ],
    },
  },
};

export function editorEntryId(hass: HomeAssistant, config: { entry?: string } | null): string | undefined {
  if (config?.entry) return config.entry;
  for (const entity of cameraEntities(hass)) {
    const id = cameraAttributes(hass, entity).entry_id;
    if (id) return id;
  }
  return entryIdFromPanels(hass);
}

export function serverLabel(hass: HomeAssistant | null, entryId: string): string {
  if (!hass) return entryId;
  const entity = cameraEntities(hass).find((id) => cameraAttributes(hass, id).entry_id === entryId);
  const name = entity ? cameraAttributes(hass, entity).friendly_name : undefined;
  return name ? `${name}, … (${entryId.slice(-6)})` : entryId;
}
