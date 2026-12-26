import type { AssistantModelProviderInfo, AssistantModelView } from '@shared/types';

export const NEW_KEY_SOURCE = 'new';

export interface AssistantModelFormProps {
  entry?: AssistantModelView;
  models: AssistantModelView[];
  modelProviders: AssistantModelProviderInfo[];
}

export interface AssistantModelPriceForm {
  input: number | null;
  cachedInput: number | null;
  output: number | null;
}
