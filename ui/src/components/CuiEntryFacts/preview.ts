import CuiEntryFacts from './CuiEntryFacts.vue';

import type { EntryMenuPreview } from '@/components/CuiEntryMenu/types.js';
import type { EntryFact } from './types.js';

const WIDTH_PX = 300;
const ROW_PX = 28;
const PADDING_PX = 16;
const MAX_ROW_FACTS = 8;
const SKIPPED_TEXT = 'button, input, select, textarea, [role="switch"], .p-skeleton, [aria-hidden="true"]';

export function factsPreview(title: string, facts: EntryFact[], subtitle?: string): EntryMenuPreview {
  const shown = facts.filter((fact) => fact.value);
  return { width: WIDTH_PX, height: factsHeight(shown.length), title, subtitle, content: { component: CuiEntryFacts, props: { facts: shown } } };
}

export function factsHeight(count: number): number {
  return Math.max(count, 1) * ROW_PX + PADDING_PX;
}

export function rowFactsPreview(row: HTMLTableRowElement): EntryMenuPreview | undefined {
  const { heading, facts } = rowFacts(row);
  if (!heading.length || !facts.length) return undefined;
  const [title, ...rest] = heading;
  return factsPreview(title, facts, rest.join(' ') || undefined);
}

export function withRowFacts(preview: EntryMenuPreview | undefined, entry: HTMLElement): EntryMenuPreview | undefined {
  if (!preview || preview.content?.component === CuiEntryFacts || !(entry instanceof HTMLTableRowElement)) return preview;
  const { facts } = rowFacts(entry);
  return facts.length ? { ...preview, facts } : preview;
}

function rowFacts(row: HTMLTableRowElement): { heading: string[]; facts: EntryFact[] } {
  const labels = headerLabels(row);
  const columns = cellColumns(row);
  let heading: string[] = [];
  const facts: EntryFact[] = [];
  Array.from(row.cells).forEach((cell, index) => {
    const parts = textParts(cell);
    if (!parts.length) return;
    if (!heading.length) heading = parts;
    else if (labels[columns[index]]) facts.push({ label: labels[columns[index]], value: parts.join(' ') });
  });
  return { heading, facts: facts.slice(0, MAX_ROW_FACTS) };
}

function headerLabels(row: HTMLTableRowElement): string[] {
  const head = row.closest('table')?.tHead;
  const cells = head?.rows[head.rows.length - 1]?.cells ?? [];
  return Array.from(cells).flatMap((cell) => Array<string>(cell.colSpan).fill(textParts(cell).join(' ')));
}

function cellColumns(row: HTMLTableRowElement): number[] {
  const section = row.parentElement as HTMLTableSectionElement;
  let spanned: number[] = [];
  for (const current of Array.from(section.rows)) {
    const columns: number[] = [];
    const next = spanned.map((left) => Math.max(left - 1, 0));
    let column = 0;
    for (const cell of Array.from(current.cells)) {
      while (spanned[column] > 0) column++;
      columns.push(column);
      for (let i = 0; i < cell.colSpan; i++) next[column + i] = cell.rowSpan - 1;
      column += cell.colSpan;
    }
    if (current === row) return columns;
    spanned = next;
  }
  return [];
}

function textParts(cell: HTMLElement): string[] {
  const parts: string[] = [];
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node instanceof HTMLInputElement ? fieldText(node) : node.nodeType === Node.TEXT_NODE ? shownText(node, cell) : undefined;
    if (text) parts.push(text);
  }
  return parts;
}

function fieldText(input: HTMLInputElement): string | undefined {
  return ['text', 'search', 'email', 'url', 'number'].includes(input.type) ? input.value.trim() : undefined;
}

function shownText(node: Node, cell: HTMLElement): string | undefined {
  const skipped = node.parentElement?.closest(SKIPPED_TEXT);
  if (skipped && cell.contains(skipped)) return undefined;
  return node.textContent?.replace(/\s+/g, ' ').trim();
}
