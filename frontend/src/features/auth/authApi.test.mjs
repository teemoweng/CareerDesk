import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AuthApiError,
  enterGuest,
  getAuthSession,
  loginOwner,
  logoutSession,
} from "./authApi.ts";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fetchArguments(fetchMock, index = 0) {
  assert.ok(fetchMock.mock.calls[index], `missing fetch call ${index}`);
  return fetchMock.mock.calls[index].arguments;
}

test("auth session lookup is a no-store same-origin read", async (context) => {
  const fetchMock = context.mock.method(
    globalThis,
    "fetch",
    async () => jsonResponse({ authenticated: false }),
  );

  assert.deepEqual(await getAuthSession(), {
    authenticated: false,
    kind: null,
    cleanup: null,
  });
  assert.deepEqual(fetchArguments(fetchMock), [
    "/api/auth/session",
    { cache: "no-store" },
  ]);
});

test("owner, guest, and logout writes use the browser write marker", async (context) => {
  const responses = [
    { authenticated: true, kind: "owner" },
    { authenticated: true, kind: "guest" },
    { authenticated: false, cleanup: "purged" },
  ];
  const fetchMock = context.mock.method(
    globalThis,
    "fetch",
    async () => jsonResponse(responses.shift()),
  );

  assert.equal((await loginOwner("teemo", "secret")).kind, "owner");
  assert.equal((await enterGuest()).kind, "guest");
  assert.equal((await logoutSession()).cleanup, "purged");

  const headers = {
    "X-CareerDesk-Request": "1",
    "Content-Type": "application/json",
  };
  assert.deepEqual(fetchArguments(fetchMock, 0), [
    "/api/auth/login",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ username: "teemo", password: "secret" }),
    },
  ]);
  assert.deepEqual(fetchArguments(fetchMock, 1), [
    "/api/auth/guest",
    { method: "POST", headers, body: "{}" },
  ]);
  assert.deepEqual(fetchArguments(fetchMock, 2), [
    "/api/auth/logout",
    { method: "POST", headers, body: "{}" },
  ]);
});

test("auth failures preserve stable status and code without exposing backend detail", async (context) => {
  context.mock.method(
    globalThis,
    "fetch",
    async () => jsonResponse({
      code: "invalid_credentials",
      detail: "diagnostic detail must stay out of UI",
    }, 401),
  );

  await assert.rejects(
    loginOwner("wrong", "wrong"),
    (reason) => reason instanceof AuthApiError
      && reason.status === 401
      && reason.code === "invalid_credentials"
      && reason.message === "Authentication request failed",
  );
});

test("malformed successful auth payloads fail closed", async (context) => {
  context.mock.method(
    globalThis,
    "fetch",
    async () => jsonResponse({ authenticated: true, kind: "administrator" }),
  );

  await assert.rejects(getAuthSession(), TypeError);
});
