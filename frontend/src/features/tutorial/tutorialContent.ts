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
