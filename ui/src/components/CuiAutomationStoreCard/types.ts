import type { AutomationCatalogEntry, AutomationRequiredInput } from '@/api/routes/automations.js';

export interface CuiAutomationStoreCardProps {
  entry: AutomationCatalogEntry;
}

export interface CuiAutomationStoreCardEmits {
  open: [entry: AutomationCatalogEntry];
}

export function formatRequiredInputs(inputs: AutomationRequiredInput[] | undefined, t: (key: string, named: Record<string, unknown>) => string): string[] {
  if (!inputs?.length) return [];
  return inputs.map((input) => t(`automations.input.${input.type}`, { count: input.count ?? 1 }));
}
