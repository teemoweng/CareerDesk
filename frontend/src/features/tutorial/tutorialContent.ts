const CONTENT_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  "00-how-to-use": () => import("./content/00-how-to-use.md?raw"),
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
