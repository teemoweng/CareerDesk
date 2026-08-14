import assert from "node:assert/strict";
import { test } from "node:test";
import { detectSystemLocale, initializeLocale } from "./localePreference.ts";
import { en, zhCN } from "./resources.ts";

test("system locale maps every Chinese variant to Simplified Chinese and defaults others to English", () => {
  assert.equal(detectSystemLocale("zh-CN"), "zh-CN");
  assert.equal(detectSystemLocale("zh-Hant-TW"), "zh-CN");
  assert.equal(detectSystemLocale("en-US"), "en");
  assert.equal(detectSystemLocale("da-DK"), "en");
});

function initialize(saved, language = "en-US") {
  const originalDocument = globalThis.document;
  globalThis.document = {
    documentElement: { lang: "" },
    title: "",
    querySelector: () => null,
  };
  try {
    return initializeLocale({
      localStorage: { getItem: () => saved },
      navigator: { language },
    });
  } finally {
    globalThis.document = originalDocument;
  }
}

test("first use defaults to Chinese even on an English system", () => {
  assert.deepEqual(initialize(null, "en-US"), { mode: "zh-CN", locale: "zh-CN" });
  assert.deepEqual(initialize("invalid", "en-US"), { mode: "zh-CN", locale: "zh-CN" });
});

test("explicit saved locale modes still win", () => {
  assert.deepEqual(initialize("en", "zh-CN"), { mode: "en", locale: "en" });
  assert.deepEqual(initialize("system", "en-US"), { mode: "system", locale: "en" });
  assert.deepEqual(initialize("system", "zh-Hant-TW"), { mode: "system", locale: "zh-CN" });
});

test("unavailable locale storage fails closed to Chinese", () => {
  const originalDocument = globalThis.document;
  globalThis.document = {
    documentElement: { lang: "" },
    title: "",
    querySelector: () => null,
  };
  try {
    assert.deepEqual(initializeLocale({
      localStorage: { getItem: () => { throw new Error("blocked"); } },
      navigator: { language: "en-US" },
    }), { mode: "zh-CN", locale: "zh-CN" });
  } finally {
    globalThis.document = originalDocument;
  }
});

test("Chinese and English resources have exact key and interpolation parity", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zhCN).sort());
  const placeholders = (value) => [...value.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)]
    .map((match) => match[1])
    .sort();
  for (const key of Object.keys(zhCN)) {
    assert.notEqual(zhCN[key].trim(), "", `${key} has an empty Chinese value`);
    assert.notEqual(en[key].trim(), "", `${key} has an empty English value`);
    assert.deepEqual(placeholders(en[key]), placeholders(zhCN[key]), `${key} placeholder drift`);
  }
});

test("the English drill navigation label stays shorter than its page title", () => {
  assert.equal(en["shell.nav.grill"], "Drill");
  assert.equal(en["shell.page.grill.title"], "Interview Drill");
});
