import { useState } from "react";
import type { FormEvent } from "react";
import { Logo } from "../../icons.tsx";
import { useT } from "../../i18n/useT.ts";
import { AuthApiError } from "./authApi.ts";
import { useAuthSession } from "./AuthSessionContext.tsx";
import type { AuthNotice } from "./authSessionState.ts";
import "./login.css";

export type LoginView = "owner" | "guest-confirm";
export type LoginStatus = "idle" | "submitting" | "error";
export type LoginError = "invalid-credentials" | "unavailable" | null;

type LoginPageSurfaceProps = Readonly<{
  view: LoginView;
  status: LoginStatus;
  error: LoginError;
  notice: AuthNotice | null;
  username: string;
  password: string;
  onUsernameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onShowGuestConfirmation: () => void;
  onCancelGuest: () => void;
  onConfirmGuest: () => void;
}>;

const JOURNEY_KEYS = [
  "auth.journey.discovery",
  "auth.journey.resume",
  "auth.journey.interview",
  "auth.journey.outcome",
] as const;

function noticeKey(notice: AuthNotice | null): string | null {
  if (notice === "session-expired") return "auth.notice.sessionExpired";
  if (notice === "session-unavailable") return "auth.notice.sessionUnavailable";
  if (notice === "cleanup-purged") return "auth.notice.cleanupPurged";
  if (notice === "cleanup-pending") return "auth.notice.cleanupPending";
  return null;
}

export function LoginPageSurface({
  view,
  status,
  error,
  notice,
  username,
  password,
  onUsernameChange,
  onPasswordChange,
  onSubmit,
  onShowGuestConfirmation,
  onCancelGuest,
  onConfirmGuest,
}: LoginPageSurfaceProps) {
  const t = useT();
  const busy = status === "submitting";
  const visibleNoticeKey = noticeKey(notice);
  return (
    <main className="login-page">
      <section className="login-brand" aria-labelledby="careerdesk-login-brand-title">
        <div className="login-wordmark">
          <Logo className="h-8 w-8 text-ink" />
          <span>CareerDesk</span>
        </div>
        <div className="login-brand-copy">
          <p className="login-eyebrow">{t("auth.brand.tagline")}</p>
          <h1 id="careerdesk-login-brand-title">{t("auth.brand.title")}</h1>
          <p>{t("auth.brand.description")}</p>
        </div>
        <ol className="login-journey" aria-label={t("auth.brand.tagline")}>
          {JOURNEY_KEYS.map((key, index) => (
            <li key={key}>
              <span className="login-journey-node" aria-hidden="true">{index + 1}</span>
              <span>{t(key)}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="login-entry" aria-labelledby="careerdesk-login-title">
        <div className="login-card">
          {visibleNoticeKey && <p className="login-notice" role="status">{t(visibleNoticeKey)}</p>}
          {view === "owner" ? (
            <>
              <p className="login-eyebrow">{t("auth.owner.eyebrow")}</p>
              <h2 id="careerdesk-login-title">{t("auth.owner.title")}</h2>
              <p className="login-card-description">{t("auth.owner.description")}</p>
              <form className="login-form" onSubmit={onSubmit}>
                <label htmlFor="careerdesk-login-username">{t("auth.owner.username")}</label>
                <input
                  id="careerdesk-login-username"
                  className="input login-input"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  disabled={busy}
                  required
                  onChange={(event) => onUsernameChange(event.target.value)}
                />
                <label htmlFor="careerdesk-login-password">{t("auth.owner.password")}</label>
                <input
                  id="careerdesk-login-password"
                  className="input login-input"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  disabled={busy}
                  required
                  onChange={(event) => onPasswordChange(event.target.value)}
                />
                {error && (
                  <p className="login-error" role="alert">
                    {t(error === "invalid-credentials" ? "auth.error.credentials" : "auth.error.unavailable")}
                  </p>
                )}
                <button className="btn-primary login-primary-action" type="submit" disabled={busy}>
                  {busy ? t("auth.owner.loggingIn") : t("auth.owner.login")}
                </button>
              </form>
              <div className="login-divider" aria-hidden="true"><span>{t("auth.owner.divider")}</span></div>
              <button
                className="btn-secondary login-guest-action"
                type="button"
                disabled={busy}
                onClick={onShowGuestConfirmation}
              >
                {t("auth.guest.enter")}
              </button>
            </>
          ) : (
            <div className="login-guest-confirm">
              <p className="login-eyebrow">{t("auth.guest.enter")}</p>
              <h2 id="careerdesk-login-title">{t("auth.guest.title")}</h2>
              <p className="login-card-description">{t("auth.guest.description")}</p>
              {error && <p className="login-error" role="alert">{t("auth.error.unavailable")}</p>}
              <div className="login-guest-confirm-actions">
                <button className="btn-primary" type="button" disabled={busy} onClick={onConfirmGuest}>
                  {busy ? t("auth.guest.entering") : t("auth.guest.confirm")}
                </button>
                <button className="btn" type="button" disabled={busy} onClick={onCancelGuest}>
                  {t("auth.guest.back")}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

export function LoginPage() {
  const { login, enterGuest, notice } = useAuthSession();
  const [view, setView] = useState<LoginView>("owner");
  const [status, setStatus] = useState<LoginStatus>("idle");
  const [error, setError] = useState<LoginError>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  async function submitOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("submitting");
    setError(null);
    try {
      await login(username, password);
    } catch (reason) {
      setStatus("error");
      setError(
        reason instanceof AuthApiError
          && (reason.status === 401 || reason.code === "invalid_credentials")
          ? "invalid-credentials"
          : "unavailable",
      );
    }
  }

  async function confirmGuest() {
    setStatus("submitting");
    setError(null);
    try {
      await enterGuest();
    } catch {
      setStatus("error");
      setError("unavailable");
    }
  }

  function changeView(next: LoginView) {
    setView(next);
    setStatus("idle");
    setError(null);
  }

  return (
    <LoginPageSurface
      view={view}
      status={status}
      error={error}
      notice={notice}
      username={username}
      password={password}
      onUsernameChange={setUsername}
      onPasswordChange={setPassword}
      onSubmit={(event) => void submitOwner(event)}
      onShowGuestConfirmation={() => changeView("guest-confirm")}
      onCancelGuest={() => changeView("owner")}
      onConfirmGuest={() => void confirmGuest()}
    />
  );
}
