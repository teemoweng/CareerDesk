import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Markdown } from "../../Markdown";
import { useLocale } from "../../i18n/localePreference";
import { useLocalizer } from "../../i18n/useLocalizer";
import { TutorialFlow } from "./TutorialFlow";
import { TUTORIAL_CHAPTERS, type TutorialChapter } from "./tutorialCatalog";
import { loadTutorialMarkdown } from "./tutorialContent";
import {
  resolveTutorialChapter,
  searchTutorialChapters,
  tutorialChapterHref,
} from "./tutorialNavigation";
import { TUTORIAL_PHASES } from "./tutorialPhases";
import { prepareTutorialChapterSelection } from "./tutorialReaderState";

function chapterKindLabel(chapter: TutorialChapter, l: ReturnType<typeof useLocalizer>) {
  if (chapter.kind === "foundation") return l("底层能力", "Foundation");
  if (chapter.kind === "engineering") return l("工程保障", "Engineering");
  return l("用户功能", "User feature");
}

function chapterAiLabel(chapter: TutorialChapter, l: ReturnType<typeof useLocalizer>) {
  if (chapter.aiRole === "required") return l("AI 介入：必需", "AI role: required");
  if (chapter.aiRole === "optional") return l("AI 介入：可选", "AI role: optional");
  return l("AI 介入：无", "AI role: none");
}

export function TutorialPage() {
  const l = useLocalizer();
  const { locale } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [roadmapExpanded, setRoadmapExpanded] = useState(false);
  const [markdown, setMarkdown] = useState("");
  const [loadedChapterSlug, setLoadedChapterSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadErrorChapterSlug, setLoadErrorChapterSlug] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const articleHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const resolution = resolveTutorialChapter(
    searchParams.get("chapter"),
    TUTORIAL_CHAPTERS,
  );
  const activeChapter = resolution.kind === "not-found" ? null : resolution.chapter;
  const filteredChapters = searchTutorialChapters(TUTORIAL_CHAPTERS, searchQuery);
  const chapterIndex = activeChapter === null
    ? -1
    : TUTORIAL_CHAPTERS.findIndex((chapter) => chapter.slug === activeChapter.slug);
  const previousChapter = chapterIndex > 0 ? TUTORIAL_CHAPTERS[chapterIndex - 1] : null;
  const nextChapter = chapterIndex >= 0 && chapterIndex < TUTORIAL_CHAPTERS.length - 1
    ? TUTORIAL_CHAPTERS[chapterIndex + 1]
    : null;
  const articleReady = activeChapter !== null && loadedChapterSlug === activeChapter.slug;
  const visibleLoadError = activeChapter !== null && loadErrorChapterSlug === activeChapter.slug
    ? loadError
    : "";

  useEffect(() => {
    if (activeChapter === null) {
      setMarkdown("");
      setLoadedChapterSlug(null);
      setLoading(false);
      setLoadError("");
      setLoadErrorChapterSlug(null);
      return;
    }

    let cancelled = false;
    setMarkdown("");
    setLoadedChapterSlug(null);
    setLoading(true);
    setLoadError("");
    setLoadErrorChapterSlug(null);

    void loadTutorialMarkdown(activeChapter.slug).then((content) => {
      if (cancelled) return;
      setMarkdown(content);
      setLoadedChapterSlug(activeChapter.slug);
      setLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setLoadError(error instanceof Error ? error.message : l("正文加载失败", "Article loading failed"));
      setLoadErrorChapterSlug(activeChapter.slug);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeChapter?.slug, l, loadAttempt]);

  function selectChapter(event: MouseEvent<HTMLAnchorElement>, slug: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const selection = prepareTutorialChapterSelection({
      resolvedChapterSlug: activeChapter?.slug ?? null,
      loadedChapterSlug,
      loading,
    }, slug);
    setLoadError("");
    setLoadErrorChapterSlug(null);
    setLoadedChapterSlug(selection.loadedChapterSlug);
    setLoading(selection.loading);
    if (selection.reloadCurrent) setLoadAttempt((attempt) => attempt + 1);
    setSearchParams({ chapter: slug });
    setRoadmapExpanded(false);
    window.requestAnimationFrame(() => {
      const heading = articleHeadingRef.current;
      if (!heading) return;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      heading.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      heading.focus({ preventScroll: true });
    });
  }

  function clearSearch() {
    setSearchQuery("");
  }

  return (
    <div className="tutorial-reader-surface min-w-0">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-y border-line py-3 text-xs text-ink-2">
        <span>{l("教学性重构顺序，不代表原项目开发历史", "A teaching sequence, not the original development history")}</span>
        <span className="font-medium text-ink-2">{l("源码基线", "Source baseline")} 1.0.2</span>
      </div>

      <div className="tutorial-reader-grid">
        <aside className="tutorial-roadmap card min-w-0 p-4" aria-labelledby="tutorial-roadmap-heading">
          <div className="flex items-center justify-between gap-3 min-[1100px]:block">
            <div>
              <p className="section-label">{l("MVP 路线图", "MVP roadmap")}</p>
              <h2 id="tutorial-roadmap-heading" className="mt-1 text-sm font-semibold text-ink">
                {l("从用户问题到可交付软件", "From user problem to deliverable software")}
              </h2>
            </div>
            <button
              type="button"
              aria-expanded={roadmapExpanded}
              aria-controls="tutorial-roadmap-content"
              onClick={() => setRoadmapExpanded((expanded) => !expanded)}
              className="btn btn-sm shrink-0 min-[1100px]:hidden"
            >
              {roadmapExpanded ? l("收起", "Collapse") : l("选择章节", "Choose chapter")}
            </button>
          </div>

          <div
            id="tutorial-roadmap-content"
            className={`${roadmapExpanded ? "block" : "hidden"} mt-4 min-[1100px]:block`}
          >
            <label htmlFor="tutorial-search" className="text-xs font-medium text-ink-2">
              {l("搜索章节", "Search chapters")}
            </label>
            <input
              id="tutorial-search"
              name="tutorial-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={l("标题、摘要或标签", "Title, summary, or tag")}
              className="input mt-1.5 w-full"
            />

            {filteredChapters.length === 0 ? (
              <div className="mt-5 border-l-2 border-warn bg-warn-soft px-3 py-3">
                <p className="text-sm font-medium text-ink">
                  {l("没有匹配的章节", "No matching chapters")}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-3">
                  {l("换一个关键词，或清空搜索查看完整路线图。", "Try another term or clear the search to see the full roadmap.")}
                </p>
                <button type="button" onClick={clearSearch} className="btn btn-sm mt-3">
                  {l("清空搜索", "Clear search")}
                </button>
              </div>
            ) : (
              <nav aria-label={l("教程章节", "Tutorial chapters")} className="tutorial-roadmap-spine mt-5 space-y-5">
                {TUTORIAL_PHASES.map((phase) => {
                  const phaseChapters = filteredChapters.filter((chapter) => chapter.phaseId === phase.id);
                  if (phaseChapters.length === 0) return null;
                  const phaseIsActive = phaseChapters.some((chapter) => chapter.slug === activeChapter?.slug);
                  return (
                    <section key={phase.id} className="tutorial-roadmap-phase relative pl-6">
                      <span
                        aria-hidden="true"
                        className={`absolute left-[0.1875rem] top-1.5 z-10 h-2.5 w-2.5 rounded-full border-2 ${
                          phaseIsActive ? "border-ember bg-ember" : "border-line-strong bg-panel"
                        }`}
                      />
                      <h3 className="text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-ink-3">
                        {l(`阶段 ${phase.order}`, `Phase ${phase.order}`)} · {l(phase.titleZh, phase.titleEn)}
                      </h3>
                      <ol className="mt-2 space-y-1">
                        {phaseChapters.map((chapter) => {
                          const selected = chapter.slug === activeChapter?.slug;
                          return (
                            <li key={chapter.slug}>
                              <Link
                                to={tutorialChapterHref(chapter.slug)}
                                aria-current={selected ? "page" : undefined}
                                onClick={(event) => selectChapter(event, chapter.slug)}
                                className={`group block min-w-0 rounded-lg border-l-2 px-2.5 py-2 transition-colors ${
                                  selected
                                    ? "border-ember bg-ember-soft text-ink"
                                    : "border-transparent text-ink-2 hover:bg-panel-2 hover:text-ink"
                                }`}
                              >
                                <span className="flex min-w-0 items-baseline gap-2">
                                  <span className="tabular-nums shrink-0 font-mono text-[11px] text-ink-3">
                                    {String(chapter.order).padStart(2, "0")}
                                  </span>
                                  <span className="min-w-0 text-sm font-medium leading-5">
                                    {l(chapter.titleZh, chapter.titleEn)}
                                  </span>
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  );
                })}
              </nav>
            )}
          </div>
        </aside>

        <article className="card min-w-0 p-5 sm:p-8 md:p-10" aria-labelledby="tutorial-article-heading">
          {resolution.kind === "not-found" ? (
            <div className="py-8 text-center sm:py-12">
              <p className="section-label">404 · {l("教程章节", "Tutorial chapter")}</p>
              <h2 id="tutorial-article-heading" ref={articleHeadingRef} tabIndex={-1} className="mt-3 text-xl font-semibold text-ink">
                {l("章节不存在", "Chapter not found")}
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-3">
                {l("这个深链没有对应当前教程目录。URL 已保留，便于你核对或修正章节编号。", "This deep link is not in the current tutorial catalog. The URL is preserved so you can check or correct the chapter slug.")}
              </p>
              <code className="mt-3 inline-block max-w-full break-all rounded bg-panel-2 px-2 py-1 text-xs text-ink-2">
                {resolution.requestedSlug}
              </code>
              <div>
                <Link to="/tutorial" className="btn-primary mt-6">
                  {l("返回教程首页", "Back to tutorial home")}
                </Link>
              </div>
            </div>
          ) : (
            <>
              <header className="border-b border-line pb-5">
                <p className="section-label">
                  {l(`阶段 ${TUTORIAL_PHASES.find((phase) => phase.id === resolution.chapter.phaseId)?.order ?? ""}`, `Phase ${TUTORIAL_PHASES.find((phase) => phase.id === resolution.chapter.phaseId)?.order ?? ""}`)}
                </p>
                <h2
                  id="tutorial-article-heading"
                  ref={articleHeadingRef}
                  tabIndex={-1}
                  className="mt-2 scroll-mt-6 text-balance text-2xl font-semibold tracking-tight text-ink sm:text-[1.75rem]"
                >
                  {l(resolution.chapter.titleZh, resolution.chapter.titleEn)}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-2">
                  {l(resolution.chapter.summaryZh, resolution.chapter.summaryEn)}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="tag bg-panel-2 text-ink-2">{chapterKindLabel(resolution.chapter, l)}</span>
                  <span className="tag bg-info-soft text-info">{chapterAiLabel(resolution.chapter, l)}</span>
                </div>
                {locale === "en" && (
                  <p role="note" className="mt-4 border-l-2 border-warn bg-warn-soft px-3 py-2 text-xs leading-relaxed text-warn">
                    Formal article bodies are currently available in Chinese.
                  </p>
                )}
              </header>

              <div className="mt-6">
                <TutorialFlow key={resolution.chapter.slug} steps={resolution.chapter.implementationFlow} />
              </div>

              <div className="tutorial-reader-body mt-7 min-w-0">
                {(loading || (!articleReady && !visibleLoadError)) && (
                  <div role="status" aria-live="polite" className="border-l-2 border-info bg-info-soft px-4 py-3 text-sm text-info">
                    {l("正在加载教程正文…", "Loading article…")}
                  </div>
                )}
                {!loading && visibleLoadError && (
                  <div role="alert" className="border-l-2 border-bad bg-bad-soft px-4 py-3 text-sm text-bad">
                    <p className="font-medium">{l("无法加载教程正文", "Article could not be loaded")}</p>
                    <p className="mt-1 break-words text-xs">{visibleLoadError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setLoadError("");
                        setLoadErrorChapterSlug(null);
                        setLoading(true);
                        setLoadAttempt((attempt) => attempt + 1);
                      }}
                      className="btn btn-sm mt-3"
                    >
                      {l("重试", "Try again")}
                    </button>
                  </div>
                )}
                {!loading && !visibleLoadError && articleReady && <Markdown text={markdown} variant="article" />}
              </div>

              <nav aria-label={l("相邻教程章节", "Adjacent tutorial chapters")} className="mt-9 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
                <div>
                  {previousChapter && (
                    <Link
                      to={tutorialChapterHref(previousChapter.slug)}
                      onClick={(event) => selectChapter(event, previousChapter.slug)}
                      className="block rounded-lg border border-line px-3 py-3 text-sm text-ink-2 transition-colors hover:border-line-strong hover:bg-panel-2 hover:text-ink"
                    >
                      <span className="block text-xs text-ink-3">{l("上一篇", "Previous")}</span>
                      <span className="mt-1 block font-medium">← {l(previousChapter.titleZh, previousChapter.titleEn)}</span>
                    </Link>
                  )}
                </div>
                <div>
                  {nextChapter && (
                    <Link
                      to={tutorialChapterHref(nextChapter.slug)}
                      onClick={(event) => selectChapter(event, nextChapter.slug)}
                      className="block rounded-lg border border-line px-3 py-3 text-left text-sm text-ink-2 transition-colors hover:border-line-strong hover:bg-panel-2 hover:text-ink sm:text-right"
                    >
                      <span className="block text-xs text-ink-3">{l("下一篇", "Next")}</span>
                      <span className="mt-1 block font-medium">{l(nextChapter.titleZh, nextChapter.titleEn)} →</span>
                    </Link>
                  )}
                </div>
              </nav>
            </>
          )}
        </article>
      </div>
    </div>
  );
}
