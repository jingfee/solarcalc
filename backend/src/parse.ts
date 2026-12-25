import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

/** A request body checked against its schema; a 400 that names what is wrong otherwise. */
export function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body ?? {});
  if (!result.success) throw new BadRequestException(z.prettifyError(result.error));
  return result.data;
}

/** A number with at most `count` decimals. */
export const decimals = (count: number) =>
  z.number().refine((value) => Number(value.toFixed(count)) === value, `At most ${count} decimals`);
