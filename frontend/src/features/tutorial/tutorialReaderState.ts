export type TutorialReaderSelectionSnapshot = Readonly<{
  resolvedChapterSlug: string | null;
  loadedChapterSlug: string | null;
  loading: boolean;
}>;

export type TutorialReaderSelectionDecision = Readonly<{
  loadedChapterSlug: string | null;
  loading: boolean;
  reloadCurrent: boolean;
}>;

export function prepareTutorialChapterSelection(
  snapshot: TutorialReaderSelectionSnapshot,
  targetSlug: string,
): TutorialReaderSelectionDecision {
  if (snapshot.resolvedChapterSlug !== targetSlug) {
    return {
      loadedChapterSlug: null,
      loading: true,
      reloadCurrent: false,
    };
  }

  if (snapshot.loadedChapterSlug === targetSlug || snapshot.loading) {
    return {
      loadedChapterSlug: snapshot.loadedChapterSlug,
      loading: snapshot.loading,
      reloadCurrent: false,
    };
  }

  return {
    loadedChapterSlug: null,
    loading: true,
    reloadCurrent: true,
  };
}
