/**
 * src/lib/api/fetcher.ts — typed SWR fetcher for first-party JSON endpoints.
 */

/** Error thrown for non-2xx responses; carries the HTTP status. */
export class FetchError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "FetchError";
    this.status = status;
  }
}

/** GETs a URL and parses JSON, throwing FetchError on a non-2xx status. */
export async function jsonFetcher<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // non-JSON error body — keep default message
    }
    throw new FetchError(message, res.status);
  }
  return res.json() as Promise<T>;
}
