import { NextResponse } from 'next/server';

/**
 * Wraps a route handler so a `Response` thrown by assertCan()/requireTenantApi() is returned
 * as-is (403 etc.) and any other error becomes a JSON 4xx/5xx with its message.
 */
export function guarded<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await handler(...args);
    } catch (err: any) {
      if (err instanceof Response) return err;
      if (err?.digest?.startsWith?.('NEXT_REDIRECT')) throw err;
      console.error('[api]', err);
      return NextResponse.json({ message: err?.message || 'Something went wrong' }, { status: err?.status || 500 });
    }
  };
}

export class BadRequest extends Error {
  status = 400;
}
