import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let server;
let AuthSessionProvider;
let GuestModeBar;
let GuestExitDialog;
let OwnerLogoutButton;

before(async () => {
  server = await createServer({
    root: new URL("../../", import.meta.url).pathname,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  ({ AuthSessionProvider } = await server.ssrLoadModule("/src/features/auth/AuthSessionContext.tsx"));
  ({ GuestModeBar, GuestExitDialog, OwnerLogoutButton } = await server.ssrLoadModule("/src/features/auth/GuestModeBar.tsx"));
  const { initializeLocale } = await server.ssrLoadModule("/src/i18n/localePreference.ts");
  const originalDocument = globalThis.document;
  globalThis.document = {
    documentElement: { lang: "" },
    title: "",
    querySelector: () => null,
  };
  try {
    initializeLocale({
      localStorage: { getItem: () => "zh-CN" },
      navigator: { language: "en-US" },
    });
  } finally {
    globalThis.document = originalDocument;
  }
});

after(async () => {
  await server?.close();
});

function contextValue(kind) {
  return {
    session: { authenticated: true, kind, cleanup: null },
    notice: null,
    busy: false,
    login: async () => {},
    enterGuest: async () => {},
    logout: async () => {},
  };
}

function renderWithSession(kind, child) {
  return renderToStaticMarkup(createElement(
    AuthSessionProvider,
    { value: contextValue(kind) },
    child,
  ));
}

test("guest shell keeps the disposable-data warning and destructive exit visible", () => {
  const html = renderWithSession("guest", createElement(GuestModeBar));
  assert.match(html, /访客模式/u);
  assert.match(html, /本次数据不会长期保留/u);
  assert.match(html, /退出并删除数据/u);
});

test("guest exit confirmation states the irreversible outcome", () => {
  const html = renderWithSession("guest", createElement(GuestExitDialog, {
    busy: false,
    error: false,
    onCancel: () => {},
    onConfirm: () => {},
  }));
  assert.match(html, /role="dialog"/u);
  assert.match(html, /aria-modal="true"/u);
  assert.match(html, /无法撤销/u);
  assert.match(html, /确认退出并删除/u);
});

test("owner shell has a quiet logout action without guest deletion copy", () => {
  const html = renderWithSession("owner", createElement(OwnerLogoutButton));
  assert.match(html, /退出登录/u);
  assert.doesNotMatch(html, /删除数据/u);
});
