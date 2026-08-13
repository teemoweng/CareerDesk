import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const pageUrl = new URL("./TutorialPage.tsx", import.meta.url);
const flowUrl = new URL("./TutorialFlow.tsx", import.meta.url);
const appUrl = new URL("../../app/App.tsx", import.meta.url);

test("the tutorial reader owns query resolution, localized search, and reading landmarks", async () => {
  const source = await readFile(pageUrl, "utf8");

  assert.match(source, /useSearchParams\(\)/);
  assert.match(source, /searchParams\.get\("chapter"\)/);
  assert.match(source, /resolveTutorialChapter/);
  assert.match(source, /resolution\.kind === "not-found"/);
  assert.match(source, /type="search"/);
  assert.match(source, /name="tutorial-search"/);
  assert.match(source, /l\("搜索章节", "Search chapters"\)/);
  assert.match(source, /<aside[\s>]/);
  assert.match(source, /<article[\s>]/);
});

test("the roadmap groups filtered chapters and preserves chapter deep links", async () => {
  const source = await readFile(pageUrl, "utf8");

  assert.match(source, /searchTutorialChapters/);
  assert.match(source, /TUTORIAL_PHASES\.map/);
  assert.match(source, /tutorial-roadmap-spine/);
  assert.match(source, /aria-current=\{[^}]+\? "page" : undefined\}/);
  assert.match(source, /setSearchParams\(\{ chapter: slug \}\)/);
  assert.match(source, /tutorialChapterHref/);
  assert.match(source, /<Link[\s\S]*?to=\{tutorialChapterHref\(chapter\.slug\)\}/);
  assert.doesNotMatch(source, /<a[\s\S]*?href=\{tutorialChapterHref\(chapter\.slug\)\}/);
  assert.match(source, /l\("没有匹配的章节", "No matching chapters"\)/);
  assert.match(source, /l\("清空搜索", "Clear search"\)/);
});

test("chapter loading guards stale imports and exposes focus and async states", async () => {
  const source = await readFile(pageUrl, "utf8");

  assert.match(source, /prepareTutorialChapterSelection/);
  assert.match(source, /let cancelled = false/);
  assert.match(source, /if \(cancelled\) return/);
  assert.match(source, /cancelled = true/);
  assert.match(source, /setLoadError\(""\)/);
  assert.match(source, /scrollIntoView\(/);
  assert.match(source, /focus\(\{ preventScroll: true \}\)/);
  assert.match(source, /role="status"/);
  assert.match(source, /role="alert"/);
});

test("the article composes the flow, formal Markdown, and catalog-order navigation", async () => {
  const source = await readFile(pageUrl, "utf8");

  assert.match(source, /TUTORIAL_CHAPTERS\.findIndex/);
  assert.match(source, /const previousChapter =/);
  assert.match(source, /const nextChapter =/);
  assert.match(source, /tutorialChapterHref\(previousChapter\.slug\)/);
  assert.match(source, /tutorialChapterHref\(nextChapter\.slug\)/);
  assert.match(source, /to=\{tutorialChapterHref\(previousChapter\.slug\)\}/);
  assert.match(source, /to=\{tutorialChapterHref\(nextChapter\.slug\)\}/);
  assert.match(source, /<TutorialFlow/);
  assert.match(source, /<Markdown text=\{markdown\} variant="article" \/>/);
  assert.match(source, /Formal article bodies are currently available in Chinese/);
});

test("implementation-flow steps remain keyboard-operable and announce their detail", async () => {
  const source = await readFile(flowUrl, "utf8");

  assert.match(source, /<button/);
  assert.match(source, /type="button"/);
  assert.match(source, /aria-pressed=/);
  assert.match(source, /aria-live="polite"/);
  assert.match(source, /selectedStep\.(responsibilityZh|responsibilityEn)/);
  assert.match(source, /selectedStep\.sourceRefs/);
  assert.match(source, /if \(steps\.length === 0\) return null/);
});

test("tutorial secondary copy uses readable contrast on its actual surfaces", async () => {
  const [pageSource, flowSource, appSource] = await Promise.all([
    readFile(pageUrl, "utf8"),
    readFile(flowUrl, "utf8"),
    readFile(appUrl, "utf8"),
  ]);

  assert.match(pageSource, /border-y border-line py-3 text-xs text-ink-2/);
  assert.match(flowSource, /<li key=\{sourceRef\} className="min-w-0 text-xs text-ink-2">/);
  assert.match(
    appSource,
    /effectivePathname === APP_ROUTE_PATHS\.tutorial \? "text-ink-2" : "text-ink-3"/,
  );
});
