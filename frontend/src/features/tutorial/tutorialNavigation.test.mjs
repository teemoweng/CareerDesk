import assert from "node:assert/strict";
import test from "node:test";

import { TUTORIAL_CHAPTERS } from "./tutorialCatalog.ts";
import {
  resolveTutorialChapter,
  searchTutorialChapters,
  tutorialChapterHref,
} from "./tutorialNavigation.ts";
import { TUTORIAL_PHASES } from "./tutorialPhases.ts";

test("the catalog exposes product definition through the guarded Agent product phase", () => {
  assert.deepEqual(
    TUTORIAL_CHAPTERS.slice(0, 22).map(({ slug, order, phaseId, dependencies }) => ({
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
        slug: "04-app-shell",
        order: 4,
        phaseId: "phase-1",
        dependencies: ["03-feature-map"],
      },
      {
        slug: "05-local-data-foundation",
        order: 5,
        phaseId: "phase-1",
        dependencies: ["04-app-shell"],
      },
      {
        slug: "06-application-board",
        order: 6,
        phaseId: "phase-1",
        dependencies: ["05-local-data-foundation"],
      },
      {
        slug: "07-application-detail",
        order: 7,
        phaseId: "phase-1",
        dependencies: ["06-application-board"],
      },
      {
        slug: "08-workbook-import",
        order: 8,
        phaseId: "phase-1",
        dependencies: ["07-application-detail"],
      },
      {
        slug: "09-resume-library",
        order: 9,
        phaseId: "phase-1",
        dependencies: ["05-local-data-foundation"],
      },
      {
        slug: "10-model-network-settings",
        order: 10,
        phaseId: "phase-2",
        dependencies: ["09-resume-library"],
      },
      {
        slug: "11-structured-ai-tasks",
        order: 11,
        phaseId: "phase-2",
        dependencies: ["10-model-network-settings"],
      },
      {
        slug: "12-resume-ai-parsing",
        order: 12,
        phaseId: "phase-2",
        dependencies: ["09-resume-library", "11-structured-ai-tasks"],
      },
      {
        slug: "13-company-role-research",
        order: 13,
        phaseId: "phase-2",
        dependencies: ["12-resume-ai-parsing"],
      },
      {
        slug: "14-resume-adaptation",
        order: 14,
        phaseId: "phase-2",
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
        phaseId: "phase-2",
        dependencies: [
          "09-resume-library",
          "10-model-network-settings",
          "11-structured-ai-tasks",
        ],
      },
      {
        slug: "16-career-assistant-chat",
        order: 16,
        phaseId: "phase-3",
        dependencies: ["15-question-set-generation"],
      },
      {
        slug: "17-agent-assembly",
        order: 17,
        phaseId: "phase-3",
        dependencies: ["16-career-assistant-chat"],
      },
      {
        slug: "18-tools-skills",
        order: 18,
        phaseId: "phase-3",
        dependencies: ["17-agent-assembly"],
      },
      {
        slug: "19-safe-agent-actions",
        order: 19,
        phaseId: "phase-3",
        dependencies: [
          "07-application-detail",
          "17-agent-assembly",
          "18-tools-skills",
        ],
      },
      {
        slug: "20-agent-manages-applications",
        order: 20,
        phaseId: "phase-3",
        dependencies: ["19-safe-agent-actions"],
      },
      {
        slug: "21-agent-records-reviews",
        order: 21,
        phaseId: "phase-3",
        dependencies: ["20-agent-manages-applications"],
      },
    ],
  );
  assert.deepEqual(TUTORIAL_CHAPTERS.map((chapter) => chapter.order), Array.from({ length: 38 }, (_, index) => index));
  assert.deepEqual(TUTORIAL_PHASES.map((phase) => phase.order), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(TUTORIAL_CHAPTERS.every((chapter) => chapter.sourceRefs.length > 0), true);
  assert.deepEqual(
    TUTORIAL_CHAPTERS.filter((chapter) => chapter.phaseId === "phase-0").map((chapter) => chapter.order),
    [0, 1, 2, 3],
  );
});

test("the feature map presents branch-specific AI inputs with complete implementation evidence", () => {
  const chapter = TUTORIAL_CHAPTERS.find(({ slug }) => slug === "03-feature-map");
  assert.ok(chapter);

  const aiStep = chapter.implementationFlow.find(({ id }) => id === "ai");
  assert.ok(aiStep);
  assert.match(aiStep.responsibilityZh, /调研不依赖简历/u);
  assert.match(aiStep.responsibilityZh, /Agent 核心工具不依赖准备产物/u);
  assert.match(aiStep.responsibilityZh, /研究快照与对话历史只在可用时复用/u);
  assert.doesNotMatch(aiStep.responsibilityZh, /依赖前置的模型设置、结构化岗位简历/u);

  const expectedSourceRefs = [
    "frontend/src/app/routePaths.ts",
    "backend/src/careerdesk/bootstrap/app.py",
    "backend/src/careerdesk/platform/database/schema.py",
    "backend/src/careerdesk/features/research/service.py",
    "backend/src/careerdesk/orchestration/application_prep/adaptation_workflow.py",
    "backend/src/careerdesk/orchestration/interview_generation/workflow.py",
    "backend/src/careerdesk/agentic/agents/career_assistant/factory.py",
    "backend/src/careerdesk/agentic/agents/career_assistant/toolset.py",
  ];
  assert.deepEqual(chapter.sourceRefs, expectedSourceRefs);
  assert.deepEqual(aiStep.sourceRefs, expectedSourceRefs);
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
