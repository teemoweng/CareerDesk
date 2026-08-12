import assert from "node:assert/strict";
import { test } from "node:test";

import { TUTORIAL_CHAPTERS } from "./tutorialCatalog.ts";
import { resolveTutorialChapter } from "./tutorialNavigation.ts";
import { prepareTutorialChapterSelection } from "./tutorialReaderState.ts";

function resolvedSlug(chapterParameter) {
  const resolution = resolveTutorialChapter(chapterParameter, TUTORIAL_CHAPTERS);
  assert.notEqual(resolution.kind, "not-found");
  return resolution.chapter.slug;
}

const readyDefaultChapter = Object.freeze({
  resolvedChapterSlug: resolvedSlug(null),
  loadedChapterSlug: resolvedSlug(null),
  loading: false,
});

test("default chapter and explicit chapter 00 preserve the same ready article", () => {
  const defaultSlug = resolvedSlug(null);
  const explicitChapterSlug = resolvedSlug("00-how-to-use");
  assert.equal(defaultSlug, explicitChapterSlug);

  for (const transition of [
    { label: "missing parameter to explicit 00", from: defaultSlug, to: explicitChapterSlug },
    { label: "explicit 00 back to missing parameter", from: explicitChapterSlug, to: defaultSlug },
  ]) {
    assert.deepEqual(
      prepareTutorialChapterSelection({
        resolvedChapterSlug: transition.from,
        loadedChapterSlug: transition.from,
        loading: false,
      }, transition.to),
      {
        loadedChapterSlug: "00-how-to-use",
        loading: false,
        reloadCurrent: false,
      },
      transition.label,
    );
  }
});

test("selecting a chapter whose import is already pending preserves that load", () => {
  assert.deepEqual(
    prepareTutorialChapterSelection({
      resolvedChapterSlug: "00-how-to-use",
      loadedChapterSlug: null,
      loading: true,
    }, "00-how-to-use"),
    {
      loadedChapterSlug: null,
      loading: true,
      reloadCurrent: false,
    },
  );
});

test("selecting a different chapter invalidates the prior article immediately", () => {
  assert.deepEqual(
    prepareTutorialChapterSelection(readyDefaultChapter, "09-resume-library"),
    {
      loadedChapterSlug: null,
      loading: true,
      reloadCurrent: false,
    },
  );
});

test("reselecting an idle chapter without ready content requests a fresh import", () => {
  assert.deepEqual(
    prepareTutorialChapterSelection({
      resolvedChapterSlug: "09-resume-library",
      loadedChapterSlug: null,
      loading: false,
    }, "09-resume-library"),
    {
      loadedChapterSlug: null,
      loading: true,
      reloadCurrent: true,
    },
  );
});
