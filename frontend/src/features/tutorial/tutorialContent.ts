const CONTENT_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  "00-how-to-use": () => import("./content/00-how-to-use.md?raw"),
  "01-user-problem": () => import("./content/01-user-problem.md?raw"),
  "02-prd-mvp": () => import("./content/02-prd-mvp.md?raw"),
  "03-feature-map": () => import("./content/03-feature-map.md?raw"),
  "09-resume-library": () => import("./content/09-resume-library.md?raw"),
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
