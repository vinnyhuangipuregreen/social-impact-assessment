import { ZodError } from 'zod';
import { fail, handleError } from '@/lib/api';
import { TitleError } from '@/services/group-titles';

export function titleFail(e: unknown) {
  if (e instanceof TitleError) return fail(e.status, e.status === 404 ? 'NOT_FOUND' : e.status === 409 ? 'CONFLICT' : 'VALIDATION', e.message, e.fields);
  if (e instanceof ZodError) return handleError(e);
  return handleError(e);
}
