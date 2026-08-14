import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import type { ReactNode } from "react";
import { syncSystemTimeZoneBeforeAppStart } from "../settings/systemTimezoneSync.ts";
import {
  enterGuest as requestGuestSession,
  getAuthSession,
  loginOwner,
  logoutSession,
} from "./authApi.ts";
import { subscribeToAuthExpired } from "../../shared/api/authEvents.ts";
import { AuthSessionProvider } from "./AuthSessionContext.tsx";
import { authSessionReducer, initialAuthSessionState } from "./authSessionState.ts";
import { LoginPage } from "./LoginPage.tsx";
import { useT } from "../../i18n/useT.ts";

function ConnectionScreen() {
  const t = useT();
  return (
    <main className="grid min-h-screen place-items-center bg-surface px-6 text-ink">
      <p className="text-sm text-ink-3">{t("auth.connecting")}</p>
    </main>
  );
}

export function AuthGate({
  children,
  unauthenticated,
}: {
  children: ReactNode;
  unauthenticated?: ReactNode;
}) {
  const [state, dispatch] = useReducer(authSessionReducer, initialAuthSessionState);
  const [busy, setBusy] = useState(false);

  const prepare = useCallback(async () => {
    await syncSystemTimeZoneBeforeAppStart();
  }, []);

  useEffect(() => {
    let active = true;
    void getAuthSession()
      .then(async (session) => {
        if (session.authenticated) await prepare();
        if (active) dispatch({ type: "session-resolved", session });
      })
      .catch(() => {
        if (active) dispatch({ type: "session-unavailable" });
      });
    return () => { active = false; };
  }, [prepare]);

  useEffect(
    () => subscribeToAuthExpired(() => dispatch({ type: "session-expired" })),
    [],
  );

  const login = useCallback(async (username: string, password: string) => {
    setBusy(true);
    try {
      const session = await loginOwner(username, password);
      await prepare();
      dispatch({ type: "authenticated", session });
    } finally {
      setBusy(false);
    }
  }, [prepare]);

  const enterGuest = useCallback(async () => {
    setBusy(true);
    try {
      const session = await requestGuestSession();
      await prepare();
      dispatch({ type: "authenticated", session });
    } finally {
      setBusy(false);
    }
  }, [prepare]);

  const logout = useCallback(async () => {
    setBusy(true);
    try {
      const response = await logoutSession();
      dispatch({ type: "logged-out", cleanup: response.cleanup });
    } finally {
      setBusy(false);
    }
  }, []);

  const value = useMemo(() => ({
    session: state.session,
    notice: state.notice,
    busy,
    login,
    enterGuest,
    logout,
  }), [busy, enterGuest, login, logout, state.notice, state.session]);

  const content = state.status === "checking"
    ? <ConnectionScreen />
    : state.status === "anonymous"
      ? unauthenticated ?? <LoginPage />
      : children;

  return <AuthSessionProvider value={value}>{content}</AuthSessionProvider>;
}
