import assert from "node:assert/strict";
import {
  realpathSync,
  readFileSync,
  statSync,
} from "node:fs";
import {
  dirname,
  isAbsolute,
  relative,
  resolve,
  sep,
} from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { TUTORIAL_CHAPTERS } from "./tutorialCatalog.ts";
import { TUTORIAL_CONTENT_SLUGS } from "./tutorialContent.ts";
import { TUTORIAL_PHASES } from "./tutorialPhases.ts";

const tutorialDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = realpathSync(resolve(tutorialDirectory, "../../../.."));
const phaseIds = new Set(TUTORIAL_PHASES.map((phase) => phase.id));
const chaptersBySlug = new Map(
  TUTORIAL_CHAPTERS.map((chapter) => [chapter.slug, chapter]),
);

const sharedHeadings = [
  "## 2. PRD 重构",
  "## 3. 用户怎么使用",
  "## 4. 实现总览",
  "## 5. 普通软件部分怎么实现",
  "## 6. AI 在哪里介入",
  "## 7. 数据、失败与安全边界",
  "## 8. 如何测试和评估",
  "## 9. AI 产品经理应该掌握什么",
  "## 10. 关键源码索引",
];

const incompleteMarker = new RegExp(
  ["T" + "BD", "TO" + "DO", "待(?:补充|完善)"].join("|"),
  "iu",
);

function requiredHeadings(chapter) {
  const firstHeading = chapter.kind === "product"
    ? "## 1. 它解决什么问题"
    : "## 1. 它支撑了哪些用户功能";
  return [firstHeading, ...sharedHeadings];
}

function assertRegularRepositoryFile(candidatePath, label) {
  const resolvedPath = resolve(candidatePath);
  const repositoryRelativePath = relative(repositoryRoot, resolvedPath);
  assert.equal(
    repositoryRelativePath === ""
      || repositoryRelativePath === ".."
      || repositoryRelativePath.startsWith(`..${sep}`)
      || isAbsolute(repositoryRelativePath),
    false,
    `${label} must resolve under the repository root`,
  );

  let realPath;
  assert.doesNotThrow(
    () => {
      realPath = realpathSync(resolvedPath);
    },
    `${label} must exist`,
  );

  const realRepositoryRelativePath = relative(repositoryRoot, realPath);
  assert.equal(
    realRepositoryRelativePath === ""
      || realRepositoryRelativePath === ".."
      || realRepositoryRelativePath.startsWith(`..${sep}`)
      || isAbsolute(realRepositoryRelativePath),
    false,
    `${label} must not escape the repository through a symlink`,
  );
  assert.equal(statSync(realPath).isFile(), true, `${label} must be a regular file`);
  return realPath;
}

test("registered tutorial chapters and literal content loaders stay in exact agreement", () => {
  assert.equal(
    new Set(TUTORIAL_CHAPTERS.map((chapter) => chapter.slug)).size,
    TUTORIAL_CHAPTERS.length,
    "tutorial chapter slugs must be unique",
  );
  assert.equal(
    new Set(TUTORIAL_CHAPTERS.map((chapter) => chapter.order)).size,
    TUTORIAL_CHAPTERS.length,
    "tutorial chapter orders must be unique",
  );
  assert.deepEqual(
    [...TUTORIAL_CONTENT_SLUGS].sort(),
    TUTORIAL_CHAPTERS.map((chapter) => chapter.slug).sort(),
    "every registered chapter must have exactly one literal Markdown loader",
  );
});

test("every registered tutorial chapter has valid prerequisites and repository evidence", () => {
  for (const chapter of TUTORIAL_CHAPTERS) {
    assert.equal(
      phaseIds.has(chapter.phaseId),
      true,
      `${chapter.slug} must belong to a registered phase`,
    );

    for (const dependencySlug of chapter.dependencies) {
      const dependency = chaptersBySlug.get(dependencySlug);
      assert.ok(
        dependency,
        `${chapter.slug} dependency ${dependencySlug} must be registered`,
      );
      assert.ok(
        dependency.order < chapter.order,
        `${chapter.slug} dependency ${dependencySlug} must have a lower order`,
      );
    }

    assert.ok(chapter.sourceRefs.length > 0, `${chapter.slug} must cite source files`);
    for (const sourceRef of chapter.sourceRefs) {
      assert.equal(
        isAbsolute(sourceRef),
        false,
        `${chapter.slug} sourceRef ${sourceRef} must be repository-relative`,
      );
      assertRegularRepositoryFile(
        resolve(repositoryRoot, sourceRef),
        `${chapter.slug} sourceRef ${sourceRef}`,
      );
    }
  }
});

test("every registered Markdown chapter follows the complete numbered article contract", () => {
  for (const chapter of TUTORIAL_CHAPTERS) {
    const markdownPath = assertRegularRepositoryFile(
      resolve(tutorialDirectory, "content", `${chapter.slug}.md`),
      `${chapter.slug} Markdown`,
    );
    const markdown = readFileSync(markdownPath, "utf8");
    const expectedTitlePrefix = `# ${String(chapter.order).padStart(2, "0")} `;
    assert.equal(
      markdown.startsWith(expectedTitlePrefix),
      true,
      `${chapter.slug} must start with ${expectedTitlePrefix}`,
    );

    let previousHeadingIndex = -1;
    for (const heading of requiredHeadings(chapter)) {
      const headingIndex = markdown.indexOf(heading);
      assert.ok(headingIndex >= 0, `${chapter.slug} is missing ${heading}`);
      assert.ok(
        headingIndex > previousHeadingIndex,
        `${chapter.slug} must keep ${heading} in numbered template order`,
      );
      previousHeadingIndex = headingIndex;
    }

    assert.doesNotMatch(
      markdown,
      incompleteMarker,
      `${chapter.slug} must not contain incomplete-work markers`,
    );
  }
});
