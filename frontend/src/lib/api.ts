
export const PRODUCTION_API_BASE = "https://voice2store-api.onrender.com/api";

/**
 * Vite embeds VITE_API_URL at build time. Ignore localhost and same-origin API paths in
 * production so a copied local env setting cannot send real storefront traffic to a visitor's PC.
 */
export function resolveApiBase(configured: string | undefined, production: boolean): string {
  const value = configured?.trim().replace(/\/+$/, "");
  if (!production) return value || "/api";
  if (!value || value.startsWith("/") || /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?(?:\/|$)/i.test(value)) {
    return PRODUCTION_API_BASE;
  }
  return value;
}

const BASE = resolveApiBase(import.meta.env.VITE_API_URL, import.meta.env.PROD);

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
type RequestBody = JsonBody | FormData;

export type TokenGetter = () => Promise<string | null | undefined>;

let getAuthToken: TokenGetter | null = null;

export function setAuthTokenGetter(getter: TokenGetter | null): void {
  getAuthToken = getter;
}

async function request<T>(
  method: string,
  path: string,
  body?: RequestBody
): Promise<T> {
  const headers: Record<string, string> = {};
  const multipart = typeof FormData !== "undefined" && body instanceof FormData;

  if (body !== undefined && !multipart) {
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
    body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) return undefined as T;

  return (await res.json()) as T;
}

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

export const apiUpload = <T>(path: string, body: FormData) => request<T>("POST", path, body);
