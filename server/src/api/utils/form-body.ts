import { errorCodes } from 'fastify';

export type FormBody = Record<string, string | string[]>;

interface FormRequest {
  routeOptions: { config: { formBody?: boolean } };
}

export function parseRouteForm(req: FormRequest, body: string | Buffer, done: (error: Error | null, body?: FormBody) => void): void {
  if (body.length > 0 && !req.routeOptions.config.formBody) {
    done(new errorCodes.FST_ERR_CTP_INVALID_MEDIA_TYPE());
    return;
  }
  done(null, parseFormBody(body.toString()));
}

export function parseFormBody(body: string): FormBody {
  const values = new Map<string, string | string[]>();

  for (const [key, value] of new URLSearchParams(body)) {
    const existing = values.get(key);

    if (existing === undefined) {
      values.set(key, value);
    } else if (Array.isArray(existing)) {
      existing.push(value);
    } else {
      values.set(key, [existing, value]);
    }
  }

  const parsed: FormBody = {};
  for (const [key, value] of values) {
    // defineProperty keeps a "__proto__" field an own property
    Object.defineProperty(parsed, key, { value, enumerable: true, writable: true, configurable: true });
  }

  return parsed;
}
