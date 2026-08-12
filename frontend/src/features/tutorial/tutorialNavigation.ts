import type { TutorialChapter } from "./tutorialCatalog.ts";

export type TutorialChapterResolution =
  | { kind: "default"; chapter: TutorialChapter }
  | { kind: "found"; chapter: TutorialChapter }
  | { kind: "not-found"; requestedSlug: string };

export function resolveTutorialChapter(
  requestedSlug: string | null,
  chapters: readonly TutorialChapter[],
): TutorialChapterResolution {
  if (requestedSlug === null) {
    const firstChapter = chapters[0];
    if (!firstChapter) throw new Error("Tutorial catalog must contain at least one chapter");
    return { kind: "default", chapter: firstChapter };
  }

  const chapter = chapters.find((item) => item.slug === requestedSlug);
  return chapter
    ? { kind: "found", chapter }
    : { kind: "not-found", requestedSlug };
}

function normalizeSearchText(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/gu, "");
}

export function searchTutorialChapters(
  chapters: readonly TutorialChapter[],
  query: string,
): TutorialChapter[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [...chapters];

  return chapters.filter((chapter) => [
    chapter.titleZh,
    chapter.titleEn,
    chapter.summaryZh,
    chapter.summaryEn,
    ...chapter.tags,
  ].some((value) => normalizeSearchText(value).includes(normalizedQuery)));
}

export function tutorialChapterHref(slug: string): string {
  return `/tutorial?chapter=${encodeURIComponent(slug)}`;
}
