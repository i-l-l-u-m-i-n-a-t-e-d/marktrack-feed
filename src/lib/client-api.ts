/** A full page load, for signing in and out: nothing private stays in memory and every part sees the new session. */
export const loadPage = (href: string) => window.location.assign(href);

// The one way the browser talks to /api. Failures always arrive as an ApiError with a sentence worth showing.
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly data?: unknown) { super(message); }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET", signal: options.signal,
      ...(options.body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(options.body) }),
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, "OFFLINE", "No connection. Check your network and try again.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  throw new ApiError(response.status, data?.error?.code ?? "SERVER_ERROR", data?.error?.message ?? "Something went wrong. Try again.", data?.error?.data);
}
