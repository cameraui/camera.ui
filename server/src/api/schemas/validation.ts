import * as zod from 'zod';

type Values = Record<string, string | number>;

export const VALIDATION_TEXT = {
  required: 'Required',
  number: 'Enter a number',
  exact_length: 'Exactly {count} characters',
  min_length: 'At least {count} characters',
  max_length: 'At most {count} characters',
  min_value: 'At least {min}',
  more_than: 'More than {min}',
  max_value: 'At most {max}',
  less_than: 'Less than {max}',
  min_items: 'At least {count} entries',
  max_items: 'At most {count} entries',
  email: 'Enter a valid email address',
  url: 'Enter a valid URL',
  web_address: 'Enter an address starting with http:// or https://',
  hostname: 'Enter a valid hostname',
  format: 'Invalid format',
  option: 'Pick one of the options',
  passwords_mismatch: 'Passwords do not match',
  password_uppercase: 'At least one uppercase letter',
  password_special: 'At least one special character, such as ! ? # & *',
  source_url: 'Start the URL with a supported protocol, such as rtsp://',
  source_name_taken: 'Another source already has this name',
  source_main_role: 'One source needs the role High, Mid or Low Resolution',
  source_main_on: 'One source with the role High, Mid or Low resolution has to stay on',
  source_one_snapshot: 'Only one source can be used for snapshots',
  source_role_once: 'Each role can only go to one source',
  time_hhmm: 'Use HH:mm',
  aspect_ratio: 'Use width:height, such as 16:9',
  aspect_ratio_positive: 'Both sides must be more than 0',
  rtsp_login: 'Only letters, digits and - . _ ~',
  host_port: 'Address and port, such as stun:2004 or 192.168.1.10:2004',
  stun_url: 'Start with stun: or stuns:',
  turn_url: 'Start with turn: or turns:',
  topic_prefix: 'Only letters, digits, _ and -, parts separated by /',
  header_name: 'Not a usable header name',
};

export type ValidationKey = keyof typeof VALIDATION_TEXT;

const NUMBER_ORIGINS = new Set(['number', 'int', 'bigint']);
const LIST_ORIGINS = new Set(['array', 'set']);

let translate: ((key: ValidationKey, values: Values) => string) | undefined;

export function installValidationText(translator?: (key: ValidationKey, values: Values) => string): void {
  translate = translator;
  zod.config({ customError: issueText });
}

export function validationText(key: ValidationKey, values: Values = {}): string {
  if (translate) return translate(key, values);
  return VALIDATION_TEXT[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
}

export function validationError(key: ValidationKey, values?: Values): { error: () => string } {
  return { error: () => validationText(key, values) };
}

export function issueText(issue: zod.core.$ZodRawIssue): string | undefined {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.input === undefined || issue.input === null || issue.input === '') return validationText('required');
      return NUMBER_ORIGINS.has(issue.expected) ? validationText('number') : undefined;
    case 'too_small': {
      const min = Number(issue.minimum);
      if (issue.exact && issue.origin === 'string') return validationText('exact_length', { count: min });
      if (issue.origin === 'string') return min <= 1 ? validationText('required') : validationText('min_length', { count: min });
      if (LIST_ORIGINS.has(issue.origin)) return min <= 1 ? validationText('required') : validationText('min_items', { count: min });
      if (NUMBER_ORIGINS.has(issue.origin)) return validationText(issue.inclusive === false ? 'more_than' : 'min_value', { min });
      return undefined;
    }
    case 'too_big': {
      const max = Number(issue.maximum);
      if (issue.exact && issue.origin === 'string') return validationText('exact_length', { count: max });
      if (issue.origin === 'string') return validationText('max_length', { count: max });
      if (LIST_ORIGINS.has(issue.origin)) return validationText('max_items', { count: max });
      if (NUMBER_ORIGINS.has(issue.origin)) return validationText(issue.inclusive === false ? 'less_than' : 'max_value', { max });
      return undefined;
    }
    case 'invalid_format':
      if (issue.format === 'email') return validationText('email');
      return validationText(issue.format === 'url' ? 'url' : 'format');
    case 'invalid_value':
      return validationText(issue.input === undefined ? 'required' : 'option');
    case 'invalid_union':
      return issue.input === undefined ? validationText('required') : undefined;
    default:
      return undefined;
  }
}
