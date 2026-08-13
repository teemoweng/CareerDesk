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
import ts from "typescript";

import { TUTORIAL_CHAPTERS } from "./tutorialCatalog.ts";
import { TUTORIAL_CONTENT_SLUGS } from "./tutorialContent.ts";
import { TUTORIAL_PHASES } from "./tutorialPhases.ts";

const tutorialDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = realpathSync(resolve(tutorialDirectory, "../../../.."));
const contentLoaderSourcePath = resolve(tutorialDirectory, "tutorialContent.ts");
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

function literalContentLoaderMappings() {
  const source = readFileSync(contentLoaderSourcePath, "utf8");
  const sourceFile = ts.createSourceFile(
    contentLoaderSourcePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const mappings = new Map();

  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name)
        || declaration.name.text !== "CONTENT_LOADERS"
        || !declaration.initializer
        || !ts.isObjectLiteralExpression(declaration.initializer)) {
        continue;
      }
      for (const property of declaration.initializer.properties) {
        assert.ok(
          ts.isPropertyAssignment(property)
            && ts.isStringLiteral(property.name)
            && ts.isArrowFunction(property.initializer)
            && ts.isCallExpression(property.initializer.body)
            && property.initializer.body.expression.kind === ts.SyntaxKind.ImportKeyword
            && property.initializer.body.arguments.length === 1
            && ts.isStringLiteral(property.initializer.body.arguments[0]),
          "CONTENT_LOADERS entries must be string-keyed arrow functions with one literal import",
        );
        mappings.set(
          property.name.text,
          property.initializer.body.arguments[0].text,
        );
      }
    }
  }

  assert.ok(mappings.size > 0, "CONTENT_LOADERS must remain a literal object mapping");
  return mappings;
}

function exactLevelTwoHeadings(markdown) {
  const headings = [];
  let fence = null;

  for (const line of markdown.split(/\r?\n/u)) {
    if (fence) {
      const closingFence = line.match(/^ {0,3}([`~]+)[ \t]*$/u);
      if (closingFence
        && closingFence[1][0] === fence.marker
        && closingFence[1].length >= fence.length) {
        fence = null;
      }
      continue;
    }

    const openingFence = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/u);
    if (openingFence) {
      fence = {
        marker: openingFence[1][0],
        length: openingFence[1].length,
      };
      continue;
    }

    if (/^## [^\s].*$/u.test(line)) headings.push(line.trimEnd());
  }

  return headings;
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
  assert.equal(TUTORIAL_CHAPTERS.length, 38);
  assert.deepEqual(TUTORIAL_CHAPTERS.map((chapter) => chapter.order), Array.from({ length: 38 }, (_, index) => index));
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

  const loaderMappings = literalContentLoaderMappings();
  assert.deepEqual(
    Object.fromEntries(loaderMappings),
    Object.fromEntries(
      TUTORIAL_CHAPTERS.map((chapter) => [
        chapter.slug,
        `./content/${chapter.slug}.md?raw`,
      ]),
    ),
    "each loader key must import its matching same-slug Markdown file with Vite raw semantics",
  );
});

test("phase 1 registers the complete deterministic local MVP in learning order", () => {
  const phaseOne = TUTORIAL_CHAPTERS
    .filter((chapter) => chapter.phaseId === "phase-1")
    .map((chapter) => ({
      slug: chapter.slug,
      order: chapter.order,
      dependencies: [...chapter.dependencies],
    }));

  assert.deepEqual(phaseOne, [
    { slug: "04-app-shell", order: 4, dependencies: ["03-feature-map"] },
    { slug: "05-local-data-foundation", order: 5, dependencies: ["04-app-shell"] },
    { slug: "06-application-board", order: 6, dependencies: ["05-local-data-foundation"] },
    { slug: "07-application-detail", order: 7, dependencies: ["06-application-board"] },
    { slug: "08-workbook-import", order: 8, dependencies: ["07-application-detail"] },
    { slug: "09-resume-library", order: 9, dependencies: ["05-local-data-foundation"] },
  ]);
});

test("phase 2 registers the reliable AI workflows with their real prerequisites", () => {
  const phaseTwo = TUTORIAL_CHAPTERS
    .filter((chapter) => chapter.phaseId === "phase-2")
    .map((chapter) => ({
      slug: chapter.slug,
      order: chapter.order,
      kind: chapter.kind,
      aiRole: chapter.aiRole,
      dependencies: [...chapter.dependencies],
    }));

  assert.deepEqual(phaseTwo, [
    {
      slug: "10-model-network-settings",
      order: 10,
      kind: "foundation",
      aiRole: "optional",
      dependencies: ["09-resume-library"],
    },
    {
      slug: "11-structured-ai-tasks",
      order: 11,
      kind: "foundation",
      aiRole: "required",
      dependencies: ["10-model-network-settings"],
    },
    {
      slug: "12-resume-ai-parsing",
      order: 12,
      kind: "product",
      aiRole: "optional",
      dependencies: ["09-resume-library", "11-structured-ai-tasks"],
    },
    {
      slug: "13-company-role-research",
      order: 13,
      kind: "product",
      aiRole: "required",
      dependencies: ["12-resume-ai-parsing"],
    },
    {
      slug: "14-resume-adaptation",
      order: 14,
      kind: "product",
      aiRole: "required",
      dependencies: [
        "09-resume-library",
        "10-model-network-settings",
        "11-structured-ai-tasks",
        "13-company-role-research",
      ],
    },
    {
      slug: "15-question-set-generation",
      order: 15,
      kind: "product",
      aiRole: "required",
      dependencies: [
        "09-resume-library",
        "10-model-network-settings",
        "11-structured-ai-tasks",
      ],
    },
  ]);
});

test("phase 3 registers the Agent product and guarded action boundary in learning order", () => {
  const phaseThree = TUTORIAL_CHAPTERS
    .filter((chapter) => chapter.phaseId === "phase-3")
    .map((chapter) => ({
      slug: chapter.slug,
      order: chapter.order,
      kind: chapter.kind,
      aiRole: chapter.aiRole,
      dependencies: [...chapter.dependencies],
    }));

  assert.deepEqual(phaseThree, [
    {
      slug: "16-career-assistant-chat",
      order: 16,
      kind: "product",
      aiRole: "required",
      dependencies: ["15-question-set-generation"],
    },
    {
      slug: "17-agent-assembly",
      order: 17,
      kind: "foundation",
      aiRole: "required",
      dependencies: ["16-career-assistant-chat"],
    },
    {
      slug: "18-tools-skills",
      order: 18,
      kind: "foundation",
      aiRole: "required",
      dependencies: ["17-agent-assembly"],
    },
    {
      slug: "19-safe-agent-actions",
      order: 19,
      kind: "foundation",
      aiRole: "required",
      dependencies: ["07-application-detail", "17-agent-assembly", "18-tools-skills"],
    },
    {
      slug: "20-agent-manages-applications",
      order: 20,
      kind: "product",
      aiRole: "required",
      dependencies: ["19-safe-agent-actions"],
    },
    {
      slug: "21-agent-records-reviews",
      order: 21,
      kind: "product",
      aiRole: "required",
      dependencies: ["20-agent-manages-applications"],
    },
  ]);
});

test("application detail teaches direct page writes separately from Agent trusted operations", () => {
  const markdown = readFileSync(
    resolve(tutorialDirectory, "content", "07-application-detail.md"),
    "utf8",
  );

  assert.match(markdown, /详情页直接编辑[^\n]*细粒度 HTTP[^\n]*repository/u);
  assert.match(markdown, /不生成 `application_update` operation[^\n]*没有通用撤销/u);
  assert.match(markdown, /Agent[^\n]*`manage_timeline`[^\n]*`operations\/update\.py`/u);
  assert.match(markdown, /`TrustedImmediateOperationsPanel`[^\n]*持久回执[^\n]*条件撤销/u);
  assert.doesNotMatch(markdown, /修改岗位后立即撤销/u);
});

test("detail and workbook flow cards expose the HTTP boundary and both workbook row limits", () => {
  const detail = chaptersBySlug.get("07-application-detail");
  const workbook = chaptersBySlug.get("08-workbook-import");
  assert.ok(detail);
  assert.ok(workbook);

  const detailApi = detail.implementationFlow.find((step) => step.id === "api");
  const detailBackend = detail.implementationFlow.find((step) => step.id === "backend");
  const workbookUser = workbook.implementationFlow.find((step) => step.id === "user");
  const workbookApi = workbook.implementationFlow.find((step) => step.id === "api");
  const workbookBackend = workbook.implementationFlow.find((step) => step.id === "backend");
  assert.ok(detailApi);
  assert.ok(detailBackend);
  assert.ok(workbookUser);
  assert.ok(workbookApi);
  assert.ok(workbookBackend);

  assert.deepEqual(detailApi.sourceRefs, [
    "backend/src/careerdesk/features/applications/api.py",
  ]);
  assert.equal(
    detailBackend.sourceRefs.includes(
      "backend/src/careerdesk/features/applications/repository/timeline.py",
    ),
    true,
  );
  assert.match(workbookUser.responsibilityZh, /读取最多 1000 条数据行/u);
  assert.match(workbookUser.responsibilityZh, /最多保留 200 个岗位候选/u);
  assert.match(workbookUser.responsibilityZh, /其余计入跳过/u);
  assert.deepEqual(workbookApi.sourceRefs, [
    "backend/src/careerdesk/features/applications/api.py",
  ]);
  assert.deepEqual(workbookBackend.sourceRefs, [
    "backend/src/careerdesk/features/applications/workbook_intake.py",
    "backend/src/careerdesk/features/applications/repository/intake.py",
  ]);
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

    assert.deepEqual(
      exactLevelTwoHeadings(markdown),
      requiredHeadings(chapter),
      `${chapter.slug} must use only the exact numbered headings in template order outside fenced code`,
    );

    assert.doesNotMatch(
      markdown,
      incompleteMarker,
      `${chapter.slug} must not contain incomplete-work markers`,
    );
  }
});

test("resume adaptation cache identity does not claim direct model-capacity fields", () => {
  const markdown = readFileSync(
    new URL("./content/14-resume-adaptation.md", import.meta.url),
    "utf8",
  );

  assert.match(markdown, /容量变化只有在改变实际模型 payload、输入形态或 summary receipt 时，才会间接改变 hash/);
  assert.doesNotMatch(markdown, /adaptation_input_hash\(\).*模型容量/);
});
