import type { CheckStatus } from '@shared/types';

export interface DiagnosticStep {
  status: CheckStatus;
  label: string;
  lines: string[];
  hint?: string;
}

export interface DiagnosticGroup {
  id: string;
  title: string;
  steps: DiagnosticStep[];
  running?: boolean;
}
