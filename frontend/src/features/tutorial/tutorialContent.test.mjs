import assert from "node:assert/strict";
import { test } from "node:test";

import {
  TUTORIAL_CONTENT_SLUGS,
  loadTutorialMarkdown,
} from "./tutorialContent.ts";

test("tutorial content exposes only chapters backed by literal Markdown loaders", () => {
  assert.deepEqual(TUTORIAL_CONTENT_SLUGS, [
    "00-how-to-use",
    "09-resume-library",
  ]);
  assert.equal(Object.isFrozen(TUTORIAL_CONTENT_SLUGS), true);
});

test("unknown tutorial content rejects instead of showing another article", async () => {
  for (const slug of ["missing", "toString"]) {
    await assert.rejects(
      () => loadTutorialMarkdown(slug),
      new RegExp(`Unknown tutorial chapter: ${slug}`),
    );
  }
});
