import { resolveApiBaseUrl } from "./backend-url";

/**
 * Minimal client for the backend data API (`/api/v1`), used by the
 * server-backed repositories. The API speaks snake_case, the app camelCase:
 * keys are converted here, in one place.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const toSnake = (key: string) =>
  key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (key: string) =>
  key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

function convertKeys(
  value: unknown,
  convert: (key: string) => string,
): unknown {
  if (Array.isArray(value))
    return value.map((item) => convertKeys(item, convert));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        convert(key),
        convertKeys(item, convert),
      ]),
    );
  }
  return value;
}

function v1Url(path: string, query?: Record<string, string | undefined>) {
  // The API base is ".../api" behind the proxy, or the bare backend URL.
  const base = resolveApiBaseUrl().replace(/\/api\/?$/, "");
  const params = new URLSearchParams(
    Object.entries(query ?? {})
      .filter((entry): entry is [string, string] => !!entry[1])
      .map(([key, value]) => [toSnake(key), value]),
  ).toString();
  return `${base}/api/v1${path}${params ? `?${params}` : ""}`;
}

export async function apiRequest<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  options: { body?: unknown; query?: Record<string, string | undefined> } = {},
): Promise<T> {
  const response = await fetch(v1Url(path, options.query), {
    method,
    credentials: "same-origin",
    headers:
      options.body === undefined ? {} : { "Content-Type": "application/json" },
    body:
      options.body === undefined
        ? undefined
        : JSON.stringify(convertKeys(options.body, toSnake)),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      response.status,
      payload?.error?.code ?? "http_error",
      payload?.error?.message ?? `HTTP ${response.status}`,
    );
  }
  if (response.status === 204) return undefined as T;
  return convertKeys((await response.json()) as Json, toCamel) as T;
}

/** GET a resource, or null when it does not exist (404). */
export async function apiGetOrNull<T>(path: string): Promise<T | null> {
  try {
    return await apiRequest<T>("GET", path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** GET every page of a cursor-paginated list. */
export async function apiList<T>(
  path: string,
  query: Record<string, string | undefined> = {},
): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await apiRequest<{ items: T[]; nextCursor: string | null }>(
      "GET",
      path,
      {
        query: { ...query, limit: "100", cursor },
      },
    );
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return items;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server ids are UUIDs; anything else (e.g. "default_0") is not on the server. */
export function isServerId(id: string): boolean {
  return UUID_PATTERN.test(id);
}
