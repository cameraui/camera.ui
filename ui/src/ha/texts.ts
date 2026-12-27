import { translate } from '@camera.ui/locales';
import catalog from '@camera.ui/locales/home_assistant';

import type { Params, TextKey } from '@camera.ui/locales';
import type { Texts } from '@camera.ui/locales/home_assistant';
import type { HaForm } from './editorForm.js';

type EditorField = keyof Texts['editor'];

export type HaTextKey = TextKey<Texts>;

export function haText(key: HaTextKey, params?: Params): string {
  return translate(catalog, document.documentElement.lang, key, params);
}

export function haOptions<G extends 'appearance' | 'mode' | 'fit' | 'click' | 'size' | 'activity_mode'>(
  group: G,
  values: (keyof Texts[G] & string)[],
): { value: string; label: string }[] {
  return values.map((value) => ({ value, label: haText(`${group}.${value}` as HaTextKey) }));
}

export function fieldLabel(fields: Record<string, EditorField>): NonNullable<HaForm['computeLabel']> {
  return ({ name }) => (name in fields ? haText(`editor.${fields[name]}`) : name);
}
