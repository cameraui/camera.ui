import { translate } from '@camera.ui/locales';
import diagnostics from '@camera.ui/locales/diagnostics';

import type { LanguageAbbreviations } from '../api/schemas/users.schema.js';
import type { CheckStatus, DiagnosticCheck, DiagnosticReport, Report, Text, Translatable } from './types.js';

const MARKS: Record<CheckStatus, string> = { ok: '[ok]     ', info: '         ', warning: '[warning]', error: '[error]  ', skipped: '[skipped]' };

export function localizeReport(report: Report, language: LanguageAbbreviations): DiagnosticReport {
  const text = (value: Text) => (typeof value === 'string' ? value : translate(diagnostics, language, value.key, localNumbers(value.params, language)));
  const checks = report.sections.flatMap((section) => section.checks);

  return {
    createdAt: report.createdAt,
    scope: report.scope,
    errors: checks.filter((check) => check.status === 'error').length,
    warnings: checks.filter((check) => check.status === 'warning').length,
    sections: report.sections.map((section) => ({
      id: section.id,
      title: text({ key: section.id }),
      pending: section.pending,
      checks: section.checks.map((check) => ({
        label: text(check.label),
        name: check.name,
        status: check.status,
        value: check.value === undefined ? undefined : [check.value].flat().map(text).join(' · '),
        hint: check.hint === undefined ? undefined : text(check.hint),
      })),
    })),
  };
}

export function reportText(report: Report): string {
  const { sections, errors, warnings, createdAt, scope } = localizeReport(report, 'en');
  const lines = [
    translate(diagnostics, 'en', 'title'),
    new Date(createdAt).toISOString(),
    translate(diagnostics, 'en', `scope_${scope}`),
    errors || warnings ? translate(diagnostics, 'en', 'summary', { errors, warnings }) : translate(diagnostics, 'en', 'summary_ok'),
  ];

  for (const section of sections) {
    lines.push('', section.title);
    const width = Math.max(...section.checks.map((check) => check.label.length));
    for (const check of section.checks) lines.push(...checkLines(check, width));
  }
  return `${lines.join('\n')}\n`;
}

function localNumbers(params: Translatable['params'] = {}, language: string): Translatable['params'] {
  // translate() needs count as a number for the plural
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => [name, typeof value === 'number' && name !== 'count' ? value.toLocaleString(language) : value]),
  );
}

function checkLines(check: DiagnosticCheck, width: number): string[] {
  const line = `  ${MARKS[check.status]} ${check.label.padEnd(width)}  ${check.value ?? ''}`.trimEnd();
  return check.hint ? [line, `            > ${check.hint}`] : [line];
}
