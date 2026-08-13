# CareerDesk Login and Guest Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the deployed browser Basic Auth prompt with a CareerDesk login page, add isolated disposable guest workspaces, and make Simplified Chinese plus Warm Light the first-use defaults.

**Architecture:** Keep the existing trusted `Remote-User`/`X-Gateway-Auth` backend boundary, but replace the embedded Basic middleware with an application session gateway. Store login sessions and guest lifecycle state in a separate private `auth.db` so the fresh-only business schema and the existing Railway volume remain compatible; guest business data continues to use the existing `user_id` tenant boundary and is deleted by one audited purge service.

**Tech Stack:** FastAPI/Starlette ASGI middleware, SQLite, Python 3.12, React 19, TypeScript, React Router, Tailwind CSS 4, Node test runner, pytest, Railway Docker deployment.

**Spec:** `docs/superpowers/specs/2026-08-13-login-and-guest-mode-design.md`

## Global Constraints

- Preserve the existing configured owner username, password, and owner `user_id`; do not reset or copy the production business database.
- Keep `/healthz`, the login shell, login assets, and `/api/auth/*` reachable without a session; require a valid session for every other API.
- Never trust browser-supplied `Remote-User` or `X-Gateway-Auth`; the session gateway replaces both headers.
- Session cookies are `HttpOnly`, `Secure` in server mode, `SameSite=Lax`, and contain an opaque random token only.
- Every guest uses a distinct unpredictable `guest:<uuid>` identity and cannot access owner or another guest's data.
- Explicit guest exit invalidates the session before purge; abandoned guest workspaces are claimed and purged no later than 24 hours after last activity.
- A failed purge is retryable and must not reactivate a guest session.
- No saved locale means `zh-CN`; no saved theme means `light`. Explicit existing preferences still win.
- Login UI reuses the existing Warm Light tokens and makes the four-step job-search path its single signature element.
- Add no registration, password reset, OAuth, multi-owner administration, network fonts, or remote image dependencies.
- All functional changes use a failing focused test before production code, then focused green, full regression, typecheck/build, and online acceptance.

## File Map

### Backend authentication

- Create `backend/src/careerdesk/platform/auth/session_store.py`: private `auth.db` schema, opaque session issuance, lookup, touch, revoke, and expired-guest claims.
- Create `backend/src/careerdesk/platform/auth/session_gateway.py`: ASGI cookie resolution, public-path rules, identity-header replacement, and API 401 responses.
- Create `backend/src/careerdesk/platform/auth/api.py`: session status, owner login, guest entry, owner logout, and guest exit endpoints.
- Create `backend/src/careerdesk/platform/auth/models.py`: Pydantic request/response contracts and the internal `SessionPrincipal` type.
- Create `backend/src/careerdesk/platform/auth/login_throttle.py`: bounded in-memory failed-login throttle keyed by direct client address.
- Modify `backend/src/careerdesk/core/config.py`: expose `auth_db_path` and session/guest lifetime constants while retaining the current embedded credentials.
- Modify `backend/src/careerdesk/bootstrap/app.py`: install the session gateway and auth router instead of Basic Auth.
- Modify `backend/src/careerdesk/bootstrap/lifespan.py`: initialize `auth.db` and own the guest cleanup loop.
- Retire `backend/src/careerdesk/platform/http/embedded_gateway.py` only after its security-header behavior is covered by replacement tests.

### Guest cleanup

- Create `backend/src/careerdesk/platform/auth/guest_cleanup.py`: claim-first purge orchestration, complete primary/derived database cleanup, upload deletion, and retry result.
- Modify `backend/src/careerdesk/platform/storage/uploads.py`: add a non-creating, symlink-safe function for locating and removing one user's category directory.
- Use `backend/src/careerdesk/agentic/memory/conversation.py`: clear authoritative conversation messages and derived retrieval indexes before the remaining tenant rows.

### Frontend authentication and design

- Create `frontend/src/features/auth/authApi.ts`: typed `/api/auth` client.
- Create `frontend/src/features/auth/AuthGate.tsx`: boot-time session state and expired-session event handling.
- Create `frontend/src/features/auth/LoginPage.tsx`: owner form, guest confirmation, errors, and loading states.
- Create `frontend/src/features/auth/login.css`: responsive Warm Light login composition, restrained entry motion, and reduced-motion behavior.
- Create `frontend/src/features/auth/AuthSessionContext.tsx`: authenticated principal, logout, and guest-exit actions.
- Create `frontend/src/features/auth/GuestModeBar.tsx`: persistent guest identity warning and destructive exit confirmation.
- Modify `frontend/src/main.tsx`: initialize defaults, then render `AuthGate` before app startup work.
- Modify `frontend/src/app/App.tsx`: show guest status/exit in desktop and mobile shells.
- Modify `frontend/src/shared/api/transport.ts`: publish one auth-expired event on authenticated request 401.
- Modify `frontend/src/i18n/localePreference.ts`: first-use Chinese default without overriding saved values.
- Modify `frontend/src/features/theme/initializeTheme.ts`: first-use Warm Light default without overriding saved values.
- Modify `frontend/src/i18n/resources.ts`: add login, guest, exit, and session-expiry strings.

### Tests and deployment documentation

- Replace/extend `backend/tests/test_embedded_gateway.py` with `backend/tests/test_session_gateway.py`.
- Create `backend/tests/test_auth_sessions.py` and `backend/tests/test_guest_cleanup.py`.
- Create `frontend/src/features/auth/authGate.test.mjs` and `frontend/src/features/auth/loginPageUx.test.mjs`.
- Create `frontend/src/app/appShellUx.test.mjs`: owner logout and guest-mode shell contracts.
- Extend `frontend/src/i18n/localePreference.test.mjs`, `frontend/src/features/theme/initializeTheme.test.mjs`, and app-shell UX tests.
- Modify `.env.example` and `README.md` to describe the application login and guest lifecycle instead of browser Basic Auth.

---

### Task 1: Owner application sessions and trusted gateway

**Files:**
- Create: `backend/src/careerdesk/platform/auth/__init__.py`
- Create: `backend/src/careerdesk/platform/auth/models.py`
- Create: `backend/src/careerdesk/platform/auth/session_store.py`
- Create: `backend/src/careerdesk/platform/auth/session_gateway.py`
- Create: `backend/src/careerdesk/platform/auth/login_throttle.py`
- Create: `backend/src/careerdesk/platform/auth/api.py`
- Modify: `backend/src/careerdesk/core/config.py`
- Modify: `backend/src/careerdesk/bootstrap/app.py`
- Modify: `backend/src/careerdesk/bootstrap/lifespan.py`
- Test: `backend/tests/test_auth_sessions.py`
- Test: `backend/tests/test_session_gateway.py`
- Test: `backend/tests/test_settings.py`

**Interfaces:**
- Produces: `SessionPrincipal(user_id: str, kind: Literal["owner", "guest"], session_id: str)`.
- Produces: `AuthSessionStore.issue_owner(user_id: str) -> IssuedSession`, `resolve(token: str) -> SessionPrincipal | None`, `revoke(token: str) -> SessionPrincipal | None`.
- Produces: `SessionGatewayMiddleware(app, store, gateway_secret, cookie_secure)`.
- Produces: `GET /api/auth/session`, `POST /api/auth/login`, and `POST /api/auth/logout`.
- Preserves: downstream `current_user_id()` sees only trusted `Remote-User` and `X-Gateway-Auth` headers.

- [ ] **Step 1: Write failing store and gateway tests**

Add tests that prove the token is opaque, only its SHA-256 digest is stored, expiration/revocation fails closed, the cookie has all required flags, public assets remain available, protected APIs return JSON 401 without a Basic challenge, and forged identity headers are replaced.

```python
def test_owner_login_sets_an_opaque_secure_session_cookie(server_client):
    response = server_client.post(
        "/api/auth/login",
        headers={"X-CareerDesk-Request": "1"},
        json={"username": "teemo", "password": "a-strong-deployment-password"},
    )
    assert response.status_code == 200
    assert response.json() == {"authenticated": True, "kind": "owner"}
    cookie = response.headers["set-cookie"]
    assert "careerdesk_session=" in cookie
    assert "HttpOnly" in cookie
    assert "Secure" in cookie
    assert "SameSite=lax" in cookie
    assert "Max-Age" not in cookie


def test_anonymous_api_is_json_401_without_basic_challenge(server_client):
    response = server_client.get("/api/settings")
    assert response.status_code == 401
    assert "www-authenticate" not in response.headers
    assert response.json()["code"] == "authentication_required"
```

- [ ] **Step 2: Run the focused tests and record RED**

Run:

```bash
cd backend
uv run pytest tests/test_auth_sessions.py tests/test_session_gateway.py tests/test_settings.py -q
```

Expected: the new test modules fail because the session store, gateway, and endpoints do not exist; existing settings tests remain green.

- [ ] **Step 3: Implement the private auth store**

Use a separate `<APP_DATA_DIR>/auth.db`, initialized with WAL and the following operational schema so the fresh-only business manifest is unchanged:

```sql
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
    session_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('owner', 'guest')),
    created_time TEXT NOT NULL,
    last_seen_time TEXT NOT NULL,
    expires_time TEXT NOT NULL,
    revoked_time TEXT
) STRICT;

CREATE TABLE IF NOT EXISTS guest_workspaces (
    user_id TEXT PRIMARY KEY CHECK (user_id LIKE 'guest:%'),
    state TEXT NOT NULL CHECK (state IN ('active', 'deleting', 'purge_failed')),
    created_time TEXT NOT NULL,
    last_active_time TEXT NOT NULL,
    expires_time TEXT NOT NULL,
    claimed_time TEXT,
    last_error_code TEXT
) STRICT;
```

Generate a 32-byte URL-safe token with `secrets.token_urlsafe(32)`, store `sha256(token.encode()).hexdigest()`, and compare lookup results by exact digest query. Use UTC ISO timestamps and a 7-day server retention for owner session rows; the browser Cookie remains session-only.

- [ ] **Step 4: Implement login throttling and auth API**

The login contract is:

```python
class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=1000)


class AuthSessionResponse(BaseModel):
    authenticated: bool
    kind: Literal["owner", "guest"] | None = None
```

Use `hmac.compare_digest` for both configured credential fields. Count at most five failed attempts in a rolling five-minute window per direct client address, return `429` after the limit, clear that address on successful login, and cap the in-memory key map at 1,000 entries by pruning expired entries first.

- [ ] **Step 5: Replace embedded Basic middleware with session gateway**

The gateway must:

```python
PUBLIC_API_PATHS = frozenset({
    "/api/auth/session",
    "/api/auth/login",
    "/api/auth/guest",
})
PUBLIC_EXACT_PATHS = frozenset({"/healthz", "/"})
PUBLIC_PREFIXES = ("/assets/",)
```

Allow frontend GET/HEAD files so the login shell can render, allow the public auth endpoints, and reject every other `/api` request without a valid session. For a valid principal, strip all client `Authorization`, `Remote-User`, and `X-Gateway-Auth` headers and append the resolved `user_id` plus the configured gateway secret.

- [ ] **Step 6: Initialize resources and run GREEN**

Initialize `auth.db` during lifespan after the instance lock and private data-tree hardening, but before accepting requests. Ensure startup validation still requires the gateway secret and configured embedded owner credentials in server mode.

Run:

```bash
cd backend
uv run pytest tests/test_auth_sessions.py tests/test_session_gateway.py tests/test_settings.py -q
uv run ruff check src/careerdesk/platform/auth src/careerdesk/bootstrap src/careerdesk/core/config.py tests/test_auth_sessions.py tests/test_session_gateway.py
```

Expected: all focused tests and lint pass.

- [ ] **Step 7: Commit**

```bash
git add backend/src/careerdesk/platform/auth backend/src/careerdesk/core/config.py backend/src/careerdesk/bootstrap/app.py backend/src/careerdesk/bootstrap/lifespan.py backend/tests/test_auth_sessions.py backend/tests/test_session_gateway.py backend/tests/test_settings.py
git commit -m "feat: add application login sessions"
```

---

### Task 2: Disposable guest workspace lifecycle

**Files:**
- Create: `backend/src/careerdesk/platform/auth/guest_cleanup.py`
- Modify: `backend/src/careerdesk/platform/auth/session_store.py`
- Modify: `backend/src/careerdesk/platform/auth/api.py`
- Modify: `backend/src/careerdesk/platform/auth/session_gateway.py`
- Modify: `backend/src/careerdesk/platform/storage/uploads.py`
- Modify: `backend/src/careerdesk/bootstrap/lifespan.py`
- Test: `backend/tests/test_guest_cleanup.py`
- Test: `backend/tests/test_auth_sessions.py`
- Test: `backend/tests/test_upload_boundaries.py`

**Interfaces:**
- Consumes: `AuthSessionStore` and `SessionPrincipal` from Task 1.
- Produces: `AuthSessionStore.issue_guest() -> IssuedSession` with `guest:<uuid>` identity.
- Produces: `claim_guest_for_purge(user_id: str) -> bool` and `claim_expired_guests(now: datetime, limit: int) -> list[str]`.
- Produces: `purge_guest_workspace(db_path: str, data_dir: Path, auth_store: AuthSessionStore, user_id: str) -> PurgeResult`.
- Produces: `POST /api/auth/guest` and guest-aware `POST /api/auth/logout`.

- [ ] **Step 1: Write failing isolation, cleanup, and expiry tests**

Seed two guests and the owner across representative tables, conversation storage, derived retrieval rows, chat uploads, and resume uploads. Require the first guest purge to remove only that guest.

```python
def test_guest_purge_removes_only_claimed_guest_data(guest_fixture):
    result = purge_guest_workspace(
        guest_fixture.db_path,
        guest_fixture.data_dir,
        guest_fixture.auth_store,
        guest_fixture.guest_a,
    )
    assert result.status == "purged"
    assert guest_fixture.count_rows(guest_fixture.guest_a) == 0
    assert guest_fixture.count_rows(guest_fixture.guest_b) > 0
    assert guest_fixture.count_rows("teemo") > 0
    assert not guest_fixture.upload_root("chat", guest_fixture.guest_a).exists()
    assert not guest_fixture.upload_root("resumes", guest_fixture.guest_a).exists()
```

Add a schema-coverage assertion: every business table except `meta` must either have `user_id`, use AgentMaker's `sc_user`, or be listed as one of the two indirect owned tables `question_knowledge` and `grill_session_items`. This makes future tables fail tests until cleanup ownership is decided.

- [ ] **Step 2: Run focused tests and record RED**

```bash
cd backend
uv run pytest tests/test_guest_cleanup.py tests/test_auth_sessions.py tests/test_upload_boundaries.py -q
```

Expected: failures for missing guest issuance, purge service, expiry claim, and safe directory removal.

- [ ] **Step 3: Implement claim-first guest issuance and invalidation**

`issue_guest()` inserts one active `guest_workspaces` row and one session row in a transaction. Every resolved guest request updates `last_active_time` and `expires_time` to `now + 24 hours`. Cleanup atomically changes `active` or `purge_failed` to `deleting` and revokes every session for that user before touching business data; middleware refuses all non-active guest principals.

- [ ] **Step 4: Implement complete tenant deletion**

Inside one `immediate_transaction`, enable deferred foreign-key checks, delete the question join rows first, delete guest-owned answers, and only then delete the session-item rows that those answers reference:

```sql
DELETE FROM question_knowledge
WHERE question_id IN (SELECT id FROM questions WHERE user_id = ?)
   OR knowledge_point_id IN (SELECT id FROM knowledge_points WHERE user_id = ?);

DELETE FROM grill_answers WHERE user_id = ?;

DELETE FROM grill_session_items
WHERE session_id IN (SELECT id FROM grill_sessions WHERE user_id = ?);
```

Clear conversation messages and derived indexes through the existing conversation-memory cleanup path first. Then enable `PRAGMA defer_foreign_keys = ON` for the tenant transaction so the existing application↔timeline and application↔resume cycles are checked only after all owned rows are gone. Delete direct rows in this exact reviewed order:

```python
TENANT_DELETE_ORDER = (
    "assistant_turn_cancellations",
    "preference_item_commands",
    "preference_item_command_owners",
    "application_intake_operation_owners",
    "review_question_occurrences",
    "question_set_items",
    "question_set_commands",
    "grill_sessions",
    "competency_progress",
    "status_log",
    "application_update_undo_commands",
    "review_timeline_entry_edit_undo_commands",
    "preference_owners",
    "questions",
    "question_sets",
    "timeline_entries",
    "applications",
    "resumes",
    "companies",
    "knowledge_points",
    "preferences",
    "assistant_turns",
    "journal",
)
```

`grill_answers` is covered by the explicit prelude above; `session_messages` is already removed by conversation cleanup and is recognized by its `sc_user` column if it exists. Before any deletion, inspect `sqlite_master` and `PRAGMA table_info`; fail with `unclassified_tenant_table` if a new table contains `user_id` but is absent from `TENANT_DELETE_ORDER` and is not `grill_answers`, or contains `sc_user` but is not `session_messages`. The only tables without a direct tenant column allowed by the audit are `meta`, `question_knowledge`, and `grill_session_items`, with the latter two covered by explicit ownership queries.

- [ ] **Step 5: Delete managed guest files safely**

Add `remove_user_upload_root(data_dir, category, user_id) -> bool` that computes the existing SHA-256 storage key without creating directories, validates every path component with `lstat`, rejects symlinks/special files, removes only regular files and the final user directory, and never recursively targets the category or uploads root.

Call it for `chat` and `resumes` only after the primary database transaction succeeds. A file cleanup failure marks the guest `purge_failed` with a non-sensitive code so the hourly retry can finish it.

- [ ] **Step 6: Add explicit guest exit and hourly expiry cleanup**

`POST /api/auth/guest` issues the guest Cookie. `POST /api/auth/logout` revokes owner sessions immediately; for guests it claims the workspace, clears the Cookie, runs purge in `asyncio.to_thread`, and returns either:

```json
{"authenticated": false, "cleanup": "purged"}
```

or:

```json
{"authenticated": false, "cleanup": "pending"}
```

In lifespan, perform one bounded startup sweep and then one sweep every 3,600 seconds. Keep the task handle in `app.state`, cancel and await it during shutdown, claim at most 100 guests per sweep, and never let one purge failure stop the loop.

- [ ] **Step 7: Run GREEN and commit**

```bash
cd backend
uv run pytest tests/test_guest_cleanup.py tests/test_auth_sessions.py tests/test_upload_boundaries.py -q
uv run ruff check src/careerdesk/platform/auth src/careerdesk/platform/storage/uploads.py tests/test_guest_cleanup.py tests/test_auth_sessions.py
cd ..
git add backend/src/careerdesk/platform/auth backend/src/careerdesk/platform/storage/uploads.py backend/src/careerdesk/bootstrap/lifespan.py backend/tests/test_guest_cleanup.py backend/tests/test_auth_sessions.py backend/tests/test_upload_boundaries.py
git commit -m "feat: add disposable guest workspaces"
```

Expected: focused tests and lint pass; a repeated purge returns the same safe terminal outcome.

---

### Task 3: Frontend authentication state and session recovery

**Files:**
- Create: `frontend/src/features/auth/authApi.ts`
- Create: `frontend/src/features/auth/AuthSessionContext.tsx`
- Create: `frontend/src/features/auth/AuthGate.tsx`
- Modify: `frontend/src/main.tsx`
- Modify: `frontend/src/shared/api/transport.ts`
- Test: `frontend/src/features/auth/authGate.test.mjs`
- Test: `frontend/src/features/auth/authApi.test.mjs`

**Interfaces:**
- Consumes: Task 1/2 `/api/auth` responses.
- Produces: `AuthSession = { authenticated: boolean; kind: "owner" | "guest" | null }`.
- Produces: `useAuthSession()` with `session`, `login`, `enterGuest`, `logout`, and `busy`.
- Produces: `AUTH_EXPIRED_EVENT = "careerdesk:auth-expired"`.

- [ ] **Step 1: Write failing auth client and gate tests**

Test boot-time session lookup, owner login, guest entry, logout, generic credential errors, preservation of the current hash deep link, and one transition back to login when transport receives 401.

```javascript
test("AuthGate keeps the requested hash and reveals the app after login", async () => {
  const source = await read("AuthGate.tsx");
  assert.match(source, /getAuthSession/);
  assert.doesNotMatch(source, /window\.location\.hash\s*=/);
  assert.match(source, /AUTH_EXPIRED_EVENT/);
});
```

- [ ] **Step 2: Run focused frontend tests and record RED**

```bash
cd frontend
npm test -- --test-name-pattern="auth|session"
```

Expected: the new auth modules and event contract are absent.

- [ ] **Step 3: Implement the auth client and provider**

Use same-origin requests and the existing browser write marker:

```ts
export type AuthSession = Readonly<{
  authenticated: boolean;
  kind: "owner" | "guest" | null;
}>;

export function loginOwner(username: string, password: string): Promise<AuthSession> {
  return postAuth("/api/auth/login", { username, password });
}

export function enterGuest(): Promise<AuthSession> {
  return postAuth("/api/auth/guest", {});
}
```

Do not persist session state, username, password, or guest ID in browser storage. Keep the original hash untouched while unauthenticated so successful authentication reveals the originally requested chapter or page.

- [ ] **Step 4: Implement session expiry propagation**

When `ensureOk` sees status 401, dispatch `AUTH_EXPIRED_EVENT` once per response before throwing the localized `HttpError`. `AuthGate` listens while authenticated and switches to unauthenticated without reloading the page. Ignore 401 from the public session probe itself to avoid an event loop.

- [ ] **Step 5: Move startup work behind authentication and run GREEN**

Render the gate immediately after locale/theme initialization. Run `syncSystemTimeZoneBeforeAppStart()` only after an authenticated session exists so the unauthenticated page does not call protected settings APIs.

```tsx
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <AuthGate>
      <App />
    </AuthGate>
  </HashRouter>,
);
```

Run:

```bash
cd frontend
npm test -- --test-name-pattern="auth|session"
npm run typecheck
```

Expected: focused tests and typecheck pass.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/features/auth frontend/src/main.tsx frontend/src/shared/api/transport.ts
git commit -m "feat: add frontend session gate"
```

---

### Task 4: Designed login page and guest-mode product shell

**Files:**
- Create: `frontend/src/features/auth/LoginPage.tsx`
- Create: `frontend/src/features/auth/login.css`
- Create: `frontend/src/features/auth/GuestModeBar.tsx`
- Modify: `frontend/src/features/auth/AuthGate.tsx`
- Modify: `frontend/src/app/App.tsx`
- Modify: `frontend/src/i18n/resources.ts`
- Test: `frontend/src/features/auth/loginPageUx.test.mjs`
- Create: `frontend/src/app/appShellUx.test.mjs`

**Interfaces:**
- Consumes: `useAuthSession()` from Task 3.
- Produces: accessible owner login, two-step guest confirmation, generic errors, and busy states.
- Produces: persistent guest banner with `退出并删除数据` action on desktop and mobile.

- [ ] **Step 1: Write failing structure, copy, and accessibility tests**

Assert real labels, autocomplete attributes, submit semantics, error `role="alert"`, guest confirmation copy, four job-search steps, guest banner, destructive confirmation, mobile breakpoint, focus-visible styles, and reduced-motion media query.

```javascript
test("login page exposes the CareerDesk journey and both entry choices", async () => {
  const page = await read("LoginPage.tsx");
  assert.match(page, /发现机会/);
  assert.match(page, /准备简历/);
  assert.match(page, /推进面试/);
  assert.match(page, /获得结果/);
  assert.match(page, /访客体验/);
  assert.match(page, /最多 24 小时自动清理/);
  assert.match(page, /autoComplete="username"/);
  assert.match(page, /autoComplete="current-password"/);
});
```

- [ ] **Step 2: Run focused tests and record RED**

```bash
cd frontend
node --test src/features/auth/loginPageUx.test.mjs src/app/appShellUx.test.mjs
```

Expected: missing LoginPage, guest bar, copy, and CSS contracts.

- [ ] **Step 3: Build the Warm Light login composition**

Implement the approved two-column layout with the existing tokens `--surface`, `--panel`, `--ink`, `--line`, and `--ember`. Keep the route spine as the only accented visual. At widths below 768px, collapse to one column and render the four stages as a compact horizontal sequence.

The form states are exactly:

```ts
type LoginView = "owner" | "guest-confirm";
type LoginStatus = "idle" | "submitting" | "error";
```

Submitting disables both entry actions. A rejected credential response always renders `用户名或密码不正确`; a guest or network failure renders `暂时无法进入，请稍后重试`.

- [ ] **Step 4: Add guest-mode status and exit behavior**

For a guest principal, render a compact bar before page banners:

```text
访客模式 · 本次数据不会长期保留                         退出并删除数据
```

Clicking exit opens a confirmation that states the action cannot be undone. On `cleanup: purged`, return to LoginPage with `临时数据已删除`; on `cleanup: pending`, return with `已退出，临时数据正在清理`. Owner mode receives a quieter “退出登录” action in the desktop sidebar footer and mobile overflow area.

- [ ] **Step 5: Verify responsive production rendering**

Run:

```bash
cd frontend
node --test src/features/auth/loginPageUx.test.mjs src/app/appShellUx.test.mjs
npm run typecheck
npm run build
```

Then render the production build at 1440×1000, 768×1024, and 390×844. Require no page-level horizontal overflow, visible form errors, visible keyboard focus, and no motion when reduced motion is enabled.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/features/auth frontend/src/app/App.tsx frontend/src/i18n/resources.ts frontend/src/index.css
git commit -m "feat: design login and guest experience"
```

---

### Task 5: Chinese and Warm Light first-use defaults

**Files:**
- Modify: `frontend/src/i18n/localePreference.ts`
- Modify: `frontend/src/features/theme/initializeTheme.ts`
- Test: `frontend/src/i18n/localePreference.test.mjs`
- Test: `frontend/src/features/theme/initializeTheme.test.mjs`

**Interfaces:**
- Preserves: saved locale modes `zh-CN`, `en`, and `system`.
- Preserves: saved themes `light`, `cool`, and `dark`.
- Changes: absence/invalid locale storage resolves to explicit `zh-CN`.
- Changes: absence/invalid theme storage resolves to explicit `light`, independent of OS dark mode.

- [ ] **Step 1: Write failing first-use and preservation tests**

```javascript
test("first use defaults to Chinese even on an English system", () => {
  const result = initializeLocale(runtime({ stored: null, language: "en-US" }));
  assert.deepEqual(result, { mode: "zh-CN", locale: "zh-CN" });
});

test("first use defaults to Warm Light even when the OS prefers dark", () => {
  assert.equal(initializeTheme(root, runtime({ stored: null, dark: true })), "light");
});
```

Also retain tests proving explicitly saved `system` follows the system locale and explicitly saved `dark` remains dark.

- [ ] **Step 2: Run the tests and record RED**

```bash
cd frontend
node --test src/i18n/localePreference.test.mjs src/features/theme/initializeTheme.test.mjs
```

Expected: only the new first-use assertions fail; saved-preference assertions remain green.

- [ ] **Step 3: Implement the narrow default changes**

Change `readMode()` to return `zh-CN` for missing or invalid storage while still accepting saved `system`. Change `initializeTheme()` so only a saved valid theme selects `cool` or `dark`; all other values select `light`. Do not write either default into localStorage during initialization.

- [ ] **Step 4: Run GREEN and commit**

```bash
cd frontend
node --test src/i18n/localePreference.test.mjs src/features/theme/initializeTheme.test.mjs
npm run typecheck
cd ..
git add frontend/src/i18n/localePreference.ts frontend/src/i18n/localePreference.test.mjs frontend/src/features/theme/initializeTheme.ts frontend/src/features/theme/initializeTheme.test.mjs
git commit -m "feat: default to Chinese warm light"
```

Expected: focused tests and typecheck pass.

---

### Task 6: Documentation, integrated verification, and Railway release

**Files:**
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `en/README.md`
- Modify if required by deployment: `railway.toml`
- Test: all frontend and backend suites plus live acceptance.

**Interfaces:**
- Consumes: all previous tasks.
- Produces: documented deployment behavior and a verified update at `https://careerdesk-production.up.railway.app/`.

- [ ] **Step 1: Update deployment documentation**

Replace “browser Basic Auth” language with the application login flow. Document that the existing `APP_EMBEDDED_GATEWAY_USERNAME` and `APP_EMBEDDED_GATEWAY_PASSWORD` now feed the CareerDesk login form, `auth.db` lives under `APP_DATA_DIR`, guests are isolated and cleaned after 24 hours, and `/healthz` is the only non-UI public probe.

- [ ] **Step 2: Run the complete local gate**

```bash
cd frontend
npm test
npm run typecheck
npm run build
cd ../backend
uv run pytest
uv run ruff check src tests
cd ..
git diff --check
```

Expected: all frontend tests, backend tests, lint, typecheck, production build, and build graph tests pass with no diff whitespace errors.

- [ ] **Step 3: Run local production acceptance**

Start the built FastAPI server with server-mode settings in a temporary data directory and verify:

1. `/healthz` returns exactly `ok` without a Cookie.
2. `/` renders the designed login page without a Basic prompt.
3. Wrong credentials stay on the form; correct credentials reveal the original hash route.
4. Owner data survives logout/login.
5. Two guest sessions cannot see each other.
6. A guest can create a role and upload a test résumé.
7. “退出并删除数据” invalidates the old Cookie and removes database rows and both upload roots.
8. New storage defaults to Chinese/Warm Light; saved English/Dark still persists.

- [ ] **Step 4: Commit the integrated release candidate**

```bash
git add .env.example README.md en/README.md railway.toml
git commit -m "docs: explain login and guest deployment"
git status --short
```

Expected: the tracked worktree is clean.

- [ ] **Step 5: Push and deploy to Railway**

Push `codex/careerdesk-tutorial-impl` to `origin`, deploy the exact tested commit through the existing Railway service, and do not change the configured owner credential values or the mounted `/app/data` volume.

- [ ] **Step 6: Run online acceptance**

Against `https://careerdesk-production.up.railway.app/`, verify the same eight behaviors from Step 3. Additionally confirm Railway reports a successful deployment, `/healthz` stays healthy, and logs contain no password, session Cookie, guest token, uploaded résumé text, or private path.

- [ ] **Step 7: Record delivery evidence**

Record the deployed commit SHA, Railway deployment status, UTC/Asia-Shanghai acceptance time, focused/full test counts, guest purge evidence, and the live URL in the final handoff. If any live gate fails, stop and roll back to the previously healthy image before reporting completion.

---

## Self-Review Record

- **Spec coverage:** Login UX, owner sessions, guest isolation, explicit deletion, 24-hour cleanup, first-use defaults, errors, responsive/a11y behavior, regression, and Railway acceptance each map to Tasks 1–6.
- **Fresh-only compatibility:** Authentication operational state is isolated in `auth.db`; no migration is added to the existing business schema or production database.
- **Type consistency:** `AuthSession.kind`, `SessionPrincipal.kind`, and API response kinds use the same `"owner" | "guest"` vocabulary. Guest cleanup returns `"purged" | "pending"` to both backend and frontend.
- **Safety:** Session invalidation precedes guest deletion; primary tenant deletion precedes file removal; retries cannot reactivate a claimed guest; schema coverage tests force an ownership decision for future tables.
- **Scope:** Authentication and guest cleanup are coupled by the same identity/session lifecycle, while UI and preference work remain independently reviewable tasks inside one deployable plan.
