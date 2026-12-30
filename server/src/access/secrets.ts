import { deleteValueByKey, getValueByKey, setValueByKey } from '../plugins/schema.js';

import type { JsonSchema, JsonSchemaWithoutCallbacks, SchemaConfig } from '@camera.ui/sdk';

const SECRET_FORMATS = new Set(['password', 'qrCode']);
const SECRET_KEY = /(?:pass(?:word|wd|phrase|code)|secret|token|pin(?:code)?|api_?key|private_?key|credentials?)$/i;
const URL_LOGIN = /(:\/\/)[^/?#\s]*@/g;

type Schema = Pick<JsonSchema, 'type'> & { key?: string };

export function withoutSecrets<T extends SchemaConfig>(config: T): T {
  const values = structuredClone(config.config);

  const schema = config.schema.map((entry) => {
    const value = getValueByKey(values, entry.key);
    if (value !== undefined) {
      if (isSecret(entry)) deleteValueByKey(values, entry.key);
      else setValueByKey(values, entry.key, shownValue(entry, value));
    }
    return shownSchema(entry);
  });

  return { ...config, schema, config: values };
}

function isSecret(schema: Schema): boolean {
  const { type, key = '', format = '' } = schema as Schema & { format?: string };
  return type === 'string' && (SECRET_FORMATS.has(format) || SECRET_KEY.test(key));
}

function shownValue(schema: Schema, value: unknown): unknown {
  if (typeof value === 'string') return value.replace(URL_LOGIN, '$1');

  const { items, properties } = schema as { items?: Schema; properties?: JsonSchemaWithoutCallbacks[] };
  if (Array.isArray(value)) {
    return items ? value.filter(() => !isSecret(items)).map((entry) => shownValue(items, entry)) : value;
  }
  if (properties && typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).map(([key, entry]): [string, unknown] | undefined => {
      const property = properties.find((candidate) => candidate.key === key);
      if (!property) return [key, entry];
      return isSecret(property) ? undefined : [key, shownValue(property, entry)];
    });
    return Object.fromEntries(entries.filter((entry) => entry !== undefined));
  }
  return value;
}

function shownSchema<T extends Schema>(schema: T): T {
  const { defaultValue, ...rest } = schema as T & { defaultValue?: unknown };
  if (defaultValue === undefined) return schema;
  return isSecret(schema) ? (rest as unknown as T) : { ...schema, defaultValue: shownValue(schema, defaultValue) };
}
