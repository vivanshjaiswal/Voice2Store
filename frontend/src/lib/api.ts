
// Typed fetch layer over the FastAPI backend.

// Production backend (Render)
const BASE = "https://voice2store-api.onrender.com/api";

// Fields are declared separately for TypeScript compatibility.
export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type JsonBody = unknown;

// Authentication token support
export type TokenGetter = () => Promise<string | null | undefined>;

let getAuthToken: TokenGetter | null = null;

export function setAuthTokenGetter(getter: TokenGetter | null): void {
  getAuthToken = getter;
}

async function request<T>(
  method: string,
  path: string,
  body?: JsonBody
): Promise<T> {
  const headers: Record<string, string> = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const token = await getAuthToken?.();

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

// API methods
export const apiGet = <T>(path: string) =>
  request<T>("GET", path);

export const apiPost = <T>(path: string, body?: JsonBody) =>
  request<T>("POST", path, body ?? null);

export const apiPut = <T>(path: string, body?: JsonBody) =>
  request<T>("PUT", path, body ?? null);

export const apiPatch = <T>(path: string, body?: JsonBody) =>
  request<T>("PATCH", path, body ?? null);

export const apiDelete = <T>(path: string) =>
  request<T>("DELETE", path);
git add frontend/src/lib/api.ts
git commit -m "Connect frontend to Render backend"
git push origin main