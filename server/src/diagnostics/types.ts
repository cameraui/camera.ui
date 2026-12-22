import type { MessageKey } from '../i18n/translate.js';

export type CheckStatus = 'ok' | 'info' | 'warning' | 'error' | 'skipped';

export type DeviceCodec = 'h264' | 'hevc' | 'hevc10' | 'mjpeg';
export type EncodeCodec = 'h264' | 'hevc';
export type ProbeResult = 'ok' | 'failed' | 'unsupported';

export interface ProbeTarget {
  type: string;
  device?: string;
}

export interface DeviceProbe {
  type: string;
  device?: string;
  opened: boolean;
  decode: Partial<Record<DeviceCodec, ProbeResult>>;
  crop: Partial<Record<DeviceCodec, ProbeResult>>;
  encode: Partial<Record<EncodeCodec, ProbeResult>>;
  snapshot?: ProbeResult;
  error?: string;
  problem?: 'crashed' | 'timeout';
}

export interface ProbeListing {
  types: string[];
  auto?: string;
  ffmpeg?: string;
  snapshot: ProbeResult;
}

export type DiagnosticMessage = Extract<MessageKey, `diagnostics.${string}`> extends `diagnostics.${infer Name}` ? Name : never;

export interface Translatable {
  key: DiagnosticMessage;
  params?: Record<string, string | number>;
}

export type Text = string | Translatable;

export interface Check {
  label: Text;
  name?: string;
  status: CheckStatus;
  value?: Text | Text[];
  hint?: Text;
}

export interface Section {
  id: DiagnosticMessage;
  pending?: boolean;
  checks: Check[];
}

export type ReportScope = 'server' | 'local';

export interface Report {
  createdAt: number;
  scope: ReportScope;
  sections: Section[];
}

export interface DiagnosticCheck {
  label: string;
  name?: string;
  status: CheckStatus;
  value?: string;
  hint?: string;
}

export interface DiagnosticSection {
  id: string;
  title: string;
  pending?: boolean;
  checks: DiagnosticCheck[];
}

export interface DiagnosticReport {
  createdAt: number;
  scope: ReportScope;
  errors: number;
  warnings: number;
  sections: DiagnosticSection[];
}

export interface DiagnosticStatus {
  running: boolean;
  report?: DiagnosticReport;
  text?: string;
}
