const CONTENT_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  "00-how-to-use": () => import("./content/00-how-to-use.md?raw"),
  "01-user-problem": () => import("./content/01-user-problem.md?raw"),
  "02-prd-mvp": () => import("./content/02-prd-mvp.md?raw"),
  "03-feature-map": () => import("./content/03-feature-map.md?raw"),
  "04-app-shell": () => import("./content/04-app-shell.md?raw"),
  "05-local-data-foundation": () => import("./content/05-local-data-foundation.md?raw"),
  "06-application-board": () => import("./content/06-application-board.md?raw"),
  "07-application-detail": () => import("./content/07-application-detail.md?raw"),
  "08-workbook-import": () => import("./content/08-workbook-import.md?raw"),
  "09-resume-library": () => import("./content/09-resume-library.md?raw"),
  "10-model-network-settings": () => import("./content/10-model-network-settings.md?raw"),
  "11-structured-ai-tasks": () => import("./content/11-structured-ai-tasks.md?raw"),
  "12-resume-ai-parsing": () => import("./content/12-resume-ai-parsing.md?raw"),
  "13-company-role-research": () => import("./content/13-company-role-research.md?raw"),
  "14-resume-adaptation": () => import("./content/14-resume-adaptation.md?raw"),
  "15-question-set-generation": () => import("./content/15-question-set-generation.md?raw"),
  "16-career-assistant-chat": () => import("./content/16-career-assistant-chat.md?raw"),
  "17-agent-assembly": () => import("./content/17-agent-assembly.md?raw"),
  "18-tools-skills": () => import("./content/18-tools-skills.md?raw"),
  "19-safe-agent-actions": () => import("./content/19-safe-agent-actions.md?raw"),
  "20-agent-manages-applications": () => import("./content/20-agent-manages-applications.md?raw"),
  "21-agent-records-reviews": () => import("./content/21-agent-records-reviews.md?raw"),
  "22-conversation-memory": () => import("./content/22-conversation-memory.md?raw"),
  "23-conversation-rag": () => import("./content/23-conversation-rag.md?raw"),
  "24-preferences-personal-state": () => import("./content/24-preferences-personal-state.md?raw"),
  "25-knowledge-journal-context": () => import("./content/25-knowledge-journal-context.md?raw"),
  "26-question-bank-progress": () => import("./content/26-question-bank-progress.md?raw"),
  "27-grill-state-machine": () => import("./content/27-grill-state-machine.md?raw"),
  "28-answer-evaluation-replay": () => import("./content/28-answer-evaluation-replay.md?raw"),
  "29-privacy-offline-policy": () => import("./content/29-privacy-offline-policy.md?raw"),
  "30-background-jobs-reliability": () => import("./content/30-background-jobs-reliability.md?raw"),
  "31-input-security-trust": () => import("./content/31-input-security-trust.md?raw"),
  "32-tracing-evals-tests": () => import("./content/32-tracing-evals-tests.md?raw"),
  "33-backup-migration-maintenance": () => import("./content/33-backup-migration-maintenance.md?raw"),
  "34-desktop-packaging-release": () => import("./content/34-desktop-packaging-release.md?raw"),
  "35-end-to-end-map": () => import("./content/35-end-to-end-map.md?raw"),
  "36-ai-pm-checklist": () => import("./content/36-ai-pm-checklist.md?raw"),
  "37-customization-guide": () => import("./content/37-customization-guide.md?raw"),
};

export const TUTORIAL_CONTENT_SLUGS: readonly string[] = Object.freeze(
  Object.keys(CONTENT_LOADERS),
);

export async function loadTutorialMarkdown(slug: string): Promise<string> {
  if (!Object.hasOwn(CONTENT_LOADERS, slug)) {
    throw new Error(`Unknown tutorial chapter: ${slug}`);
  }
  const loader = CONTENT_LOADERS[slug];
  const module = await loader();
  return module.default;
}
