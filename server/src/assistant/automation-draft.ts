import * as zod from 'zod';

import { AUTOMATION_CATALOG } from './automation-catalog.js';
import { languageName } from './prompt.js';
import { automationCatalogData, checkedFlow } from './tools/automations.js';

import type { Access } from '../access/access.js';
import type { BuiltFlow } from './automation-catalog.js';

export interface AutomationDraft extends BuiltFlow {
  name: string;
}

export const DRAFT_SCHEMA = zod.object({
  name: zod.string(),
  nodes: zod.array(zod.object({ id: zod.string(), type: zod.string(), data: zod.string() })),
  edges: zod.array(zod.object({ source: zod.string(), target: zod.string(), sourceHandle: zod.string() })),
});

export type DraftOutput = zod.output<typeof DRAFT_SCHEMA>;

const BRANCHING_TYPES = new Set(AUTOMATION_CATALOG.filter((node) => node.handles).map((node) => node.type));

export function draftPrompt(language: string, access: Access): string {
  // prettier-ignore
  return [
    'You turn a wish in words into a camera.ui automation: nodes and edges built only from the catalog below. Answer only with the draft object.',
    `The user writes in ${languageName(language)}. Write the name and every text a person reads (titles, messages) in that language.`,
    '',
    'Output:',
    '- name: a short name for the automation.',
    '- nodes: id is a short unique id like "t1", "c1", "a1"; type is a node type from the catalog; ' +
    'data is a JSON object string with that type\'s fields, "{}" when none.',
    '- edges: source and target are node ids; sourceHandle is "true" or "false" when the source is a condition, "" otherwise.',
    '- Use ids of cameras, sensors and automations from the catalog, never invent one. When the wish names a device the catalog lacks, pick the closest match.',
    '- A time before or after a sun event goes into offsetMinutes of trigger-sun.',
    '- Counting is action-variable with operator "+=" and value "1". Read kept values with their prefix: {{state.name}} or {{global.name}}.',
    '',
    `Catalog: ${JSON.stringify(automationCatalogData(access))}`,
  ].join('\n');
}

export function toDraft(output: DraftOutput): { draft: AutomationDraft } | { errors: string[] } {
  const nodes = output.nodes.map((node) => ({ id: node.id, type: node.type, data: parseData(node.data) }));
  const broken = nodes.filter((node) => !node.data).map((node) => `Node "${node.id}": data must be a JSON object string.`);
  if (broken.length) return { errors: broken };

  // the schema makes every edge carry a handle, only the one leaving a condition means something
  const types = new Map(nodes.map((node) => [node.id, node.type]));
  const edges = output.edges.map((edge) => ({
    source: edge.source,
    target: edge.target,
    ...(edge.sourceHandle && BRANCHING_TYPES.has(types.get(edge.source) ?? '') ? { sourceHandle: edge.sourceHandle } : {}),
  }));
  const built = checkedFlow(nodes, edges);
  return 'errors' in built ? built : { draft: { name: output.name.trim() || 'Automation', ...built.flow } };
}

function parseData(raw: string): Record<string, unknown> | undefined {
  try {
    const data: unknown = JSON.parse(raw || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}
