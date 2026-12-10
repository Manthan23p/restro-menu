/**
 * Thin fetch wrapper. All calls are same-origin (/api/... is proxied to the ASP.NET Core API by next.config.ts),
 * so the HttpOnly admin cookie is sent automatically and never touched by JavaScript.
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const ADMIN_UNAUTHORIZED_EVENT = "restro:admin-unauthorized";

/**
 * Fired after every successful change (save, ready, paid, …) so every list on screen reloads at once instead of
 * waiting for its next poll. It also reaches the other tabs of this browser (kitchen, waiter, cashier, admin).
 */
export const DATA_CHANGED_EVENT = "restro:data-changed";
const CHANNEL = "restro-data";
let channel: BroadcastChannel | null = null;

function dataChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!channel) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => window.dispatchEvent(new Event(DATA_CHANGED_EVENT)); // a change made in another tab
  }
  return channel;
}

/** Start listening for changes made in other tabs. Safe to call many times. */
export function listenForDataChanges() {
  dataChannel();
}

function announceChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
  dataChannel()?.postMessage(1);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Please check your connection and try again.", "network_error");
  }

  const changed = !!init.method && init.method !== "GET" && res.ok;
  if (changed) announceChange();

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = undefined;
    }
  }

  if (!res.ok) {
    const problem = (data ?? {}) as { detail?: string; title?: string; code?: string; details?: unknown };
    if (res.status === 401 && path.startsWith("/api/admin") && typeof window !== "undefined") {
      window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT));
    }
    const fallback =
      res.status === 429
        ? "Too many requests. Please wait a moment and try again."
        : res.status >= 500
          ? "The server had a problem. Please try again."
          : `Request failed (${res.status}).`;
    throw new ApiError(res.status, problem.detail || problem.title || fallback, problem.code, problem.details);
  }

  return data as T;
}

const json = (body: unknown) => (body === undefined ? undefined : JSON.stringify(body));

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body: json(body) }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body: json(body) }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body: json(body) }),
  del: <T = void>(path: string) => request<T>(path, { method: "DELETE" }),
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ url: string }>("/api/admin/uploads", { method: "POST", body: form });
  },
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}
