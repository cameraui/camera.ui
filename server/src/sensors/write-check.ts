import { checkPropertyWrite } from '@camera.ui/sdk/internal';

import type { SensorPropertySpec } from '@camera.ui/sdk';

const MAX_STRING_LENGTH = 1024;
const MAX_OBJECT_KEYS = 16;

export function checkServerSensorWrite(spec: SensorPropertySpec | undefined, property: string, value: unknown): unknown {
  if (!spec?.writable) throw new Error(`${property} is not writable`);
  if (!matchesType(spec, value)) throw new Error(`${property} takes a value of type ${spec.type}`);
  return checkPropertyWrite({ [property]: spec }, property, value);
}

function matchesType(spec: SensorPropertySpec, value: unknown): boolean {
  switch (spec.type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return Number.isFinite(value);
    case 'string':
      return typeof value === 'string' && value.length <= MAX_STRING_LENGTH;
    case 'enum':
      return typeof value === 'string' || Number.isFinite(value);
    case 'object':
      return isFlatObject(value, spec.keys);
  }
}

function isFlatObject(value: unknown, keys: readonly string[] | undefined): boolean {
  if (typeof value !== 'object' || value === null || Object.getPrototypeOf(value) !== Object.prototype) return false;
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) return false;
  return entries.every(([key, member]) => (!keys || keys.includes(key)) && isScalar(member));
}

function isScalar(value: unknown): boolean {
  return typeof value === 'boolean' || Number.isFinite(value) || (typeof value === 'string' && value.length <= MAX_STRING_LENGTH);
}
