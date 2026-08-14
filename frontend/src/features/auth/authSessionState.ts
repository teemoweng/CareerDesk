import type { AuthCleanup, AuthSession } from "./authApi.ts";

export type AuthNotice =
  | "session-expired"
  | "session-unavailable"
  | "cleanup-purged"
  | "cleanup-pending";

export type AuthSessionState = Readonly<{
  status: "checking" | "anonymous" | "ready";
  session: AuthSession | null;
  notice: AuthNotice | null;
}>;

export type AuthSessionAction =
  | Readonly<{ type: "session-resolved"; session: AuthSession }>
  | Readonly<{ type: "session-unavailable" }>
  | Readonly<{ type: "authenticated"; session: AuthSession }>
  | Readonly<{ type: "session-expired" }>
  | Readonly<{ type: "logged-out"; cleanup: AuthCleanup | null }>;

export const initialAuthSessionState: AuthSessionState = Object.freeze({
  status: "checking",
  session: null,
  notice: null,
});

export function authSessionReducer(
  state: AuthSessionState,
  action: AuthSessionAction,
): AuthSessionState {
  switch (action.type) {
    case "session-resolved":
      return action.session.authenticated
        ? { status: "ready", session: action.session, notice: null }
        : { status: "anonymous", session: null, notice: null };
    case "session-unavailable":
      return { status: "anonymous", session: null, notice: "session-unavailable" };
    case "authenticated":
      return action.session.authenticated
        ? { status: "ready", session: action.session, notice: null }
        : state;
    case "session-expired":
      return { status: "anonymous", session: null, notice: "session-expired" };
    case "logged-out":
      return {
        status: "anonymous",
        session: null,
        notice: action.cleanup === "purged"
          ? "cleanup-purged"
          : action.cleanup === "pending"
            ? "cleanup-pending"
            : null,
      };
  }
}
