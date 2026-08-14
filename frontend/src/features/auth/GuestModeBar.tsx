import { useState } from "react";
import { useT } from "../../i18n/useT.ts";
import { useAuthSession } from "./AuthSessionContext.tsx";

export function GuestExitDialog({
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  error: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-ink/35 p-4 backdrop-blur-[3px]">
      <section
        className="w-full max-w-md rounded-2xl border border-line bg-panel p-5 shadow-[var(--shadow-pop)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-exit-dialog-title"
        aria-describedby="guest-exit-dialog-description"
      >
        <h2 id="guest-exit-dialog-title" className="text-lg font-semibold tracking-tight">
          {t("auth.guestBar.dialogTitle")}
        </h2>
        <p id="guest-exit-dialog-description" className="mt-2 text-sm leading-relaxed text-ink-2">
          {t("auth.guestBar.dialogDescription")}
        </p>
        {error && <p className="mt-3 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad" role="alert">{t("auth.guestBar.error")}</p>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn" disabled={busy} onClick={onCancel}>
            {t("auth.guestBar.cancel")}
          </button>
          <button type="button" className="btn btn-danger" disabled={busy} onClick={onConfirm}>
            {busy ? t("auth.guestBar.deleting") : t("auth.guestBar.confirm")}
          </button>
        </div>
      </section>
    </div>
  );
}

export function GuestModeBar() {
  const t = useT();
  const { session, logout, busy } = useAuthSession();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(false);
  if (session?.kind !== "guest") return null;

  async function confirmExit() {
    setError(false);
    try {
      await logout();
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-col gap-2 rounded-xl border border-warn/25 bg-warn-soft px-3.5 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-ink-2">
          <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-warn">
            <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden="true" />
            {t("auth.guestBar.label")}
          </span>
          <span aria-hidden="true">·</span>
          <span>{t("auth.guestBar.message")}</span>
        </div>
        <button
          type="button"
          className="self-start text-xs font-semibold text-bad underline decoration-bad/30 underline-offset-4 hover:decoration-bad sm:self-auto"
          disabled={busy}
          onClick={() => setConfirming(true)}
        >
          {t("auth.guestBar.exit")}
        </button>
      </div>
      {confirming && (
        <GuestExitDialog
          busy={busy}
          error={error}
          onCancel={() => { setConfirming(false); setError(false); }}
          onConfirm={() => void confirmExit()}
        />
      )}
    </>
  );
}

export function OwnerLogoutButton({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const { session, logout, busy } = useAuthSession();
  const [error, setError] = useState(false);
  if (session?.kind !== "owner") return null;

  async function signOut() {
    setError(false);
    try {
      await logout();
    } catch {
      setError(true);
    }
  }

  const label = busy ? t("auth.owner.loggingOut") : t("auth.owner.logout");
  return (
    <button
      type="button"
      className={compact
        ? "rounded-lg px-2 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:bg-panel-2 hover:text-ink"
        : "btn w-full justify-start text-ink-2"}
      aria-label={label}
      title={error ? t("auth.owner.logoutError") : label}
      disabled={busy}
      onClick={() => void signOut()}
    >
      <svg viewBox="0 0 18 18" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7.2 3.2H4.4A1.4 1.4 0 0 0 3 4.6v8.8a1.4 1.4 0 0 0 1.4 1.4h2.8M10.8 6l3 3-3 3M13.5 9H6.8" />
      </svg>
      {!compact && <span>{label}</span>}
    </button>
  );
}
