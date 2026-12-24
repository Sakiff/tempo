import { ObjectId } from 'mongodb';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const details = result.error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    message,
  }));
  throw new HttpError(400, 'VALIDATION_ERROR', 'Check the request fields.', details);
}

export const objectId = z
  .hex()
  .length(24)
  .transform((value) => new ObjectId(value));

const decimal = z.string().regex(/^\d+$/).transform(Number);
export const pagination = z.strictObject({
  limit: decimal.pipe(z.int().min(1).max(100)).optional(),
  offset: decimal.pipe(z.int().min(0)).optional(),
});
