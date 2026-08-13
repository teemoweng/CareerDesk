import assert from "node:assert/strict";
import { test } from "node:test";

import {
  TUTORIAL_CONTENT_SLUGS,
  loadTutorialMarkdown,
} from "./tutorialContent.ts";

test("tutorial content exposes product definition through the Agent product phase with literal Markdown loaders", () => {
  assert.deepEqual(TUTORIAL_CONTENT_SLUGS, [
    "00-how-to-use",
    "01-user-problem",
    "02-prd-mvp",
    "03-feature-map",
    "04-app-shell",
    "05-local-data-foundation",
    "06-application-board",
    "07-application-detail",
    "08-workbook-import",
    "09-resume-library",
    "10-model-network-settings",
    "11-structured-ai-tasks",
    "12-resume-ai-parsing",
    "13-company-role-research",
    "14-resume-adaptation",
    "15-question-set-generation",
    "16-career-assistant-chat",
    "17-agent-assembly",
    "18-tools-skills",
    "19-safe-agent-actions",
    "20-agent-manages-applications",
    "21-agent-records-reviews",
    "22-conversation-memory",
    "23-conversation-rag",
    "24-preferences-personal-state",
    "25-knowledge-journal-context",
    "26-question-bank-progress",
    "27-grill-state-machine",
    "28-answer-evaluation-replay",
    "29-privacy-offline-policy",
    "30-background-jobs-reliability",
    "31-input-security-trust",
    "32-tracing-evals-tests",
    "33-backup-migration-maintenance",
    "34-desktop-packaging-release",
    "35-end-to-end-map",
    "36-ai-pm-checklist",
    "37-customization-guide",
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
