import * as zod from 'zod';

export const paginationQuerySchema = zod.object({
  start: zod.coerce.number().optional(),
  page: zod.coerce.number().optional(),
  pageSize: zod.coerce.number().optional(),
});

export function shortName(limit: number): (name: string) => string {
  return (name) =>
    name
      .replace(/\p{Cc}+/gu, ' ')
      .slice(0, limit)
      .trim();
}

export const cameraNameSchema = zod.string().transform(shortName(128)).pipe(zod.string().min(1));

export type PaginationQueryInput = zod.output<typeof paginationQuerySchema>;

export function partialWithoutDefaults<T extends zod.ZodRawShape, C extends zod.core.$ZodObjectConfig>(schema: zod.ZodObject<T, C>): ReturnType<typeof schema.partial> {
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => [key, field instanceof zod.ZodDefault ? field.unwrap() : field]));
  return schema.extend(shape).partial() as unknown as ReturnType<typeof schema.partial>;
}
