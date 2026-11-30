export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.method && options.method !== "GET") {
    // A login or logout rotates the session token. Always use the current session's value.
    const session = await api<{ csrf: string }>("/session");
    headers.set("X-CSRF-TOKEN", session.csrf);
  }
  let response: Response;
  try {
    response = await fetch("/api" + path, { ...options, headers, cache: "no-store", credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "Could not reach the shop. Check your connection and retry.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const fallback = response.status === 401 ? "Sign in to the staff workspace."
      : response.status === 403 ? "Your session changed. Please try again."
      : response.status === 413 ? "Choose a smaller photo and try again."
      : "Could not complete that request. Check the details and retry.";
    throw new ApiError(response.status, body.message || fallback);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export function post<T>(path: string, data: unknown): Promise<T> {
  return api<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
}
export function reason(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
