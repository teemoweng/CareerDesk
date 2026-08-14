import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

let server;
let LoginPageSurface;

before(async () => {
  server = await createServer({
    root: new URL("../../../", import.meta.url).pathname,
    appType: "custom",
    logLevel: "silent",
    server: { middlewareMode: true },
  });
  ({ LoginPageSurface } = await server.ssrLoadModule("/src/features/auth/LoginPage.tsx"));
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

function render(overrides = {}) {
  return renderToStaticMarkup(createElement(LoginPageSurface, {
    view: "owner",
    status: "idle",
    error: null,
    notice: null,
    username: "",
    password: "",
    onUsernameChange: () => {},
    onPasswordChange: () => {},
    onSubmit: () => {},
    onShowGuestConfirmation: () => {},
    onCancelGuest: () => {},
    onConfirmGuest: () => {},
    ...overrides,
  }));
}

test("login page renders the real job-search journey and accessible owner form", () => {
  const html = render();

  for (const step of ["发现机会", "准备简历", "推进面试", "获得结果"]) {
    assert.match(html, new RegExp(step));
  }
  assert.match(html, /把求职过程，变成一套可管理的工作流/u);
  assert.match(html, /<form[^>]*>/u);
  assert.match(html, /<label[^>]*for="careerdesk-login-username"/u);
  assert.match(html, /id="careerdesk-login-username"[^>]*autoComplete="username"/u);
  assert.match(html, /<label[^>]*for="careerdesk-login-password"/u);
  assert.match(html, /id="careerdesk-login-password"[^>]*type="password"[^>]*autoComplete="current-password"/u);
  assert.match(html, /<button[^>]*type="submit"[^>]*>登录<\/button>/u);
  assert.match(html, /访客体验/u);
});

test("guest entry requires an explicit confirmation with the deletion boundary", () => {
  const html = render({ view: "guest-confirm" });

  assert.match(html, /体验结束后不可恢复/u);
  assert.match(html, /最多 24 小时自动清理/u);
  assert.match(html, /确认进入访客模式/u);
  assert.match(html, /返回登录/u);
  assert.doesNotMatch(html, /type="password"/u);
});

test("login errors and busy states are announced and disable both entry actions", () => {
  const failed = render({ error: "invalid-credentials", status: "error" });
  assert.match(failed, /role="alert"/u);
  assert.match(failed, /用户名或密码不正确/u);

  const busy = render({ status: "submitting" });
  assert.match(busy, /正在登录…/u);
  assert.equal((busy.match(/<button[^>]*disabled=""/gu) ?? []).length, 2);
});
