import assert from "node:assert/strict";
import test from "node:test";

import { TUTORIAL_CHAPTERS } from "./tutorialCatalog.ts";
import {
  resolveTutorialChapter,
  searchTutorialChapters,
  tutorialChapterHref,
} from "./tutorialNavigation.ts";
import { TUTORIAL_PHASES } from "./tutorialPhases.ts";

test("the catalog exposes the complete product-definition phase before the first implementation slice", () => {
  assert.deepEqual(
    TUTORIAL_CHAPTERS.map(({ slug, order, phaseId, dependencies }) => ({
      slug,
      order,
      phaseId,
      dependencies,
    })),
    [
      {
        slug: "00-how-to-use",
        order: 0,
        phaseId: "phase-0",
        dependencies: [],
      },
      {
        slug: "01-user-problem",
        order: 1,
        phaseId: "phase-0",
        dependencies: ["00-how-to-use"],
      },
      {
        slug: "02-prd-mvp",
        order: 2,
        phaseId: "phase-0",
        dependencies: ["01-user-problem"],
      },
      {
        slug: "03-feature-map",
        order: 3,
        phaseId: "phase-0",
        dependencies: ["02-prd-mvp"],
      },
      {
        slug: "09-resume-library",
        order: 9,
        phaseId: "phase-1",
        dependencies: ["00-how-to-use"],
      },
    ],
  );
  assert.deepEqual(TUTORIAL_PHASES.map((phase) => phase.order), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(TUTORIAL_CHAPTERS.every((chapter) => chapter.sourceRefs.length > 0), true);
  assert.deepEqual(
    TUTORIAL_CHAPTERS.filter((chapter) => chapter.phaseId === "phase-0").map((chapter) => chapter.order),
    [0, 1, 2, 3],
  );
});

test("missing chapter selects the first chapter but an unknown slug stays invalid", () => {
  const defaultResult = resolveTutorialChapter(null, TUTORIAL_CHAPTERS);
  assert.equal(defaultResult.kind, "default");
  assert.equal(defaultResult.chapter.slug, "00-how-to-use");

  const foundResult = resolveTutorialChapter("09-resume-library", TUTORIAL_CHAPTERS);
  assert.equal(foundResult.kind, "found");
  assert.equal(foundResult.chapter.slug, "09-resume-library");

  assert.deepEqual(resolveTutorialChapter("missing", TUTORIAL_CHAPTERS), {
    kind: "not-found",
    requestedSlug: "missing",
  });
});

test("search normalizes whitespace and case across Chinese and English metadata", () => {
  assert.deepEqual(
    searchTutorialChapters(TUTORIAL_CHAPTERS, "  MARKDOWN  ").map((item) => item.slug),
    ["09-resume-library"],
  );
  assert.deepEqual(
    searchTutorialChapters(TUTORIAL_CHAPTERS, "模型是否介入").map((item) => item.slug),
    ["00-how-to-use"],
  );
  assert.deepEqual(
    searchTutorialChapters(TUTORIAL_CHAPTERS, "  RESUME   LIBRARY ").map((item) => item.slug),
    ["09-resume-library"],
  );
  assert.deepEqual(
    searchTutorialChapters(TUTORIAL_CHAPTERS, "上传 并 解析").map((item) => item.slug),
    ["09-resume-library"],
  );
});

test("search preserves catalog order and never returns the catalog itself", () => {
  const before = TUTORIAL_CHAPTERS.map((chapter) => chapter.slug);
  const result = searchTutorialChapters(TUTORIAL_CHAPTERS, "");

  assert.notStrictEqual(result, TUTORIAL_CHAPTERS);
  assert.deepEqual(result.map((chapter) => chapter.slug), before);
  assert.deepEqual(TUTORIAL_CHAPTERS.map((chapter) => chapter.slug), before);
});

test("chapter links use the stable encoded chapter contract", () => {
  assert.equal(
    tutorialChapterHref("09-resume-library"),
    "/tutorial?chapter=09-resume-library",
  );
  assert.equal(
    tutorialChapterHref("章节 / start"),
    "/tutorial?chapter=%E7%AB%A0%E8%8A%82%20%2F%20start",
  );
});
