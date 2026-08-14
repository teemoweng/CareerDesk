import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AUTH_EXPIRED_EVENT,
  publishAuthExpired,
  subscribeToAuthExpired,
} from "../../shared/api/authEvents.ts";
import {
  authSessionReducer,
  initialAuthSessionState,
} from "./authSessionState.ts";

const owner = Object.freeze({ authenticated: true, kind: "owner", cleanup: null });
const guest = Object.freeze({ authenticated: true, kind: "guest", cleanup: null });

test("the auth state machine fails closed and keeps cleanup outcomes", () => {
  assert.deepEqual(initialAuthSessionState, {
    status: "checking",
    session: null,
    notice: null,
  });

  const ready = authSessionReducer(initialAuthSessionState, {
    type: "session-resolved",
    session: owner,
  });
  assert.deepEqual(ready, { status: "ready", session: owner, notice: null });

  const expired = authSessionReducer(ready, { type: "session-expired" });
  assert.deepEqual(expired, {
    status: "anonymous",
    session: null,
    notice: "session-expired",
  });

  const guestReady = authSessionReducer(expired, {
    type: "authenticated",
    session: guest,
  });
  assert.deepEqual(guestReady, { status: "ready", session: guest, notice: null });

  const loggedOut = authSessionReducer(guestReady, {
    type: "logged-out",
    cleanup: "pending",
  });
  assert.deepEqual(loggedOut, {
    status: "anonymous",
    session: null,
    notice: "cleanup-pending",
  });

  assert.deepEqual(authSessionReducer(initialAuthSessionState, {
    type: "session-resolved",
    session: { authenticated: false, kind: null, cleanup: null },
  }), { status: "anonymous", session: null, notice: null });
});

test("a protected 401 publishes one expiry event per response", () => {
  const target = new EventTarget();
  let count = 0;
  const unsubscribe = subscribeToAuthExpired(() => { count += 1; }, target);
  try {
    const unauthorized = new Response(null, { status: 401 });
    assert.equal(publishAuthExpired(unauthorized, target), true);
    assert.equal(publishAuthExpired(unauthorized, target), false);
    assert.equal(count, 1);

    assert.equal(
      publishAuthExpired(new Response(null, { status: 403 }), target),
      false,
    );
    assert.equal(count, 1);
  } finally {
    unsubscribe();
  }
  target.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  assert.equal(count, 1);
});
