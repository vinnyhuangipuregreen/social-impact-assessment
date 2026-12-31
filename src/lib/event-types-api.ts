import { fail, handleError } from '@/lib/api';
import { EventTypeError } from '@/services/event-types';

export function typeFail(e: unknown) {
  if (e instanceof EventTypeError) return fail(e.status, e.status === 404 ? 'NOT_FOUND' : e.status === 409 ? 'CONFLICT' : 'VALIDATION', e.message, e.fields);
  return handleError(e);
}
