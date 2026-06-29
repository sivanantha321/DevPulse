/**
 * src/lib/api/error.ts
 *
 * Uniform API error contract shared by every route handler.
 * Error body shape (SPEC §2.4): { error: { code: string, message: string } }
 */

import { NextResponse } from "next/server";

/** Stable, machine-readable error codes returned by the API. */
export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL";

/** The JSON body returned for any non-2xx response. */
export interface ApiErrorBody {
  error: { code: ApiErrorCode; message: string };
}

/** Default HTTP status for each error code. */
const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

/**
 * Builds a uniform error JSON response. The HTTP status defaults to the code's
 * canonical status but can be overridden (e.g. CONFLICT used as 429).
 */
export function errorResponse(
  code: ApiErrorCode,
  message: string,
  status?: number,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code, message } },
    { status: status ?? STATUS_BY_CODE[code] },
  );
}

/**
 * Wraps a handler so any thrown error becomes a 500 with the uniform body,
 * keeping per-route try/catch boilerplate out of the handlers. The handler may
 * itself return error responses (e.g. 400/401/404) — those pass through.
 */
export async function withErrorHandling<T>(
  handler: () => Promise<NextResponse<T>>,
): Promise<NextResponse<T>> {
  try {
    return await handler();
  } catch (err) {
    console.error("Unhandled API error:", err);
    return errorResponse("INTERNAL", "An unexpected error occurred.") as NextResponse<T>;
  }
}
