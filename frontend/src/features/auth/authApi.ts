import { WRITE_HEADERS } from "../../shared/api/headers.ts";

export type AuthKind = "owner" | "guest";
export type AuthCleanup = "purged" | "pending";

export type AuthSession = Readonly<{
  authenticated: boolean;
  kind: AuthKind | null;
  cleanup: AuthCleanup | null;
}>;

export class AuthApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null) {
    super("Authentication request failed");
    this.name = "AuthApiError";
    this.status = status;
    this.code = code;
  }
}

function normalizeSession(payload: unknown): AuthSession {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Invalid authentication response");
  }
  const candidate = payload as Record<string, unknown>;
  if (typeof candidate.authenticated !== "boolean") {
    throw new TypeError("Invalid authentication response");
  }
  const kind = candidate.kind ?? null;
  const cleanup = candidate.cleanup ?? null;
  if (kind !== null && kind !== "owner" && kind !== "guest") {
    throw new TypeError("Invalid authentication response");
  }
  if (cleanup !== null && cleanup !== "purged" && cleanup !== "pending") {
    throw new TypeError("Invalid authentication response");
  }
  if (candidate.authenticated && kind === null) {
    throw new TypeError("Invalid authentication response");
  }
  if (!candidate.authenticated && kind !== null) {
    throw new TypeError("Invalid authentication response");
  }
  return Object.freeze({
    authenticated: candidate.authenticated,
    kind,
    cleanup,
  });
}

async function authError(response: Response): Promise<AuthApiError> {
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  return new AuthApiError(
    response.status,
    typeof payload?.code === "string" ? payload.code : null,
  );
}

async function readAuthResponse(response: Response): Promise<AuthSession> {
  if (!response.ok) throw await authError(response);
  return normalizeSession(await response.json());
}

async function postAuth(url: string, body: unknown = {}): Promise<AuthSession> {
  const response = await fetch(url, {
    method: "POST",
    headers: { ...WRITE_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readAuthResponse(response);
}

export async function getAuthSession(): Promise<AuthSession> {
  return readAuthResponse(await fetch("/api/auth/session", { cache: "no-store" }));
}

export function loginOwner(username: string, password: string): Promise<AuthSession> {
  return postAuth("/api/auth/login", { username, password });
}

export function enterGuest(): Promise<AuthSession> {
  return postAuth("/api/auth/guest");
}

export function logoutSession(): Promise<AuthSession> {
  return postAuth("/api/auth/logout");
}
