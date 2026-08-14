import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { AuthNotice, AuthSessionState } from "./authSessionState.ts";
import type { AuthSession } from "./authApi.ts";

export type AuthSessionContextValue = Readonly<{
  session: AuthSession | null;
  notice: AuthNotice | null;
  busy: boolean;
  login: (username: string, password: string) => Promise<void>;
  enterGuest: () => Promise<void>;
  logout: () => Promise<void>;
}>;

const AuthSessionContext = createContext<AuthSessionContextValue | null>(null);

export function AuthSessionProvider({
  value,
  children,
}: {
  value: AuthSessionContextValue;
  children: ReactNode;
}) {
  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSessionContextValue {
  const value = useContext(AuthSessionContext);
  if (value === null) throw new Error("useAuthSession must be used within AuthGate");
  return value;
}

export function authenticatedSession(state: AuthSessionState): AuthSession | null {
  return state.status === "ready" ? state.session : null;
}
