# CareerDesk Tutorial Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the runnable “教程 / 产品重构” shell: route, navigation group, local visibility switch, searchable roadmap, deep-linked Markdown reader, interactive implementation flow, responsive layout, and build integration.

**Architecture:** The tutorial is a lazy-loaded React feature at `/tutorial`. Pure TypeScript modules own visibility, catalog metadata, query resolution, and search; React components render those contracts. Markdown is bundled through literal Vite `?raw` imports, and no tutorial backend endpoint or user-data access is introduced.

**Tech Stack:** React 19, TypeScript 5.7, React Router 7, Vite 6, Tailwind CSS 4, react-markdown 10, Node test runner.

## Global Constraints

- Follow `docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md` exactly.
- Keep “教程” parallel to “管理”; its first child is “产品重构”.
- `/tutorial?chapter=<slug>` is the only chapter URL contract.
- Hiding tutorial removes only navigation; direct `/tutorial` access remains available.
- Tutorial code never reads career data, calls a model, or adds a tutorial backend API.
- Reuse CareerDesk semantic tokens and system fonts; add no external asset or network font.
- Preserve existing compact Markdown rendering for chat and generated artifacts.
- Implement production behavior with RED → GREEN → REFACTOR; human prose itself earns no unit test.
- The platform milestone contains final chapters `00-how-to-use` and `09-resume-library`; the content plan expands the catalog to 38 chapters.

## File Structure

New tutorial files separate persistence, metadata, navigation rules, Markdown loading, UI composition, and content. Existing app-shell files only compose the new feature. This avoids putting tutorial behavior into the already-large `App.tsx` or `SettingsPage.tsx`.

---

### Task 1: Tutorial visibility preference

**Files:**
- Create: `frontend/src/features/tutorial/tutorialVisibilityPreference.test.mjs`
- Create: `frontend/src/features/tutorial/tutorialVisibilityPreference.ts`

**Interfaces:**
- Produces: `tutorialNavigationIsVisible(storage?)`, `saveTutorialNavigationVisibility(visible, storage?, notify?)`, `subscribeToTutorialVisibility(listener, runtime?)`, `TUTORIAL_VISIBILITY_EVENT`.
- Consumers: Tasks 2 and 6.

- [ ] **Step 1: Write the failing behavior tests**

```js
test("tutorial stays visible unless the exact hidden value is stored", () => {
  assert.equal(tutorialNavigationIsVisible(memoryStorage()), true);
  assert.equal(tutorialNavigationIsVisible(memoryStorage({
    "careerdesk.tutorial.navigation.v1": "hidden",
  })), false);
  assert.equal(tutorialNavigationIsVisible(memoryStorage({
    "careerdesk.tutorial.navigation.v1": "unexpected",
  })), true);
});

test("tutorial visibility persists before notifying the shell", () => {
  const storage = memoryStorage();
  const observed = [];
  assert.equal(saveTutorialNavigationVisibility(false, storage, () => {
    observed.push(tutorialNavigationIsVisible(storage));
  }), true);
  assert.deepEqual(observed, [false]);
});

test("blocked storage keeps tutorial visible and never notifies", () => {
  const blocked = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("blocked"); },
  };
  assert.equal(tutorialNavigationIsVisible(blocked), true);
  assert.equal(saveTutorialNavigationVisibility(false, blocked, () => assert.fail()), false);
});
```

- [ ] **Step 2: Run the test and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialVisibilityPreference.test.mjs`

Expected: FAIL because `tutorialVisibilityPreference.ts` does not exist.

- [ ] **Step 3: Implement the smallest preference module**

Use storage key `careerdesk.tutorial.navigation.v1` and event `careerdesk:tutorial-visibility-change`. Match Grill’s safe storage semantics. `subscribeToTutorialVisibility` listens to the custom event and `storage`, then returns a cleanup callback.

- [ ] **Step 4: Run focused and full tests**

```bash
cd frontend
node --experimental-strip-types --test src/features/tutorial/tutorialVisibilityPreference.test.mjs
npm test
```

Expected: focused tests PASS and the existing suite remains PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/tutorial/tutorialVisibilityPreference.ts frontend/src/features/tutorial/tutorialVisibilityPreference.test.mjs
git commit -m "feat: add tutorial visibility preference"
```

### Task 2: Route and parallel shell navigation

**Files:**
- Modify: `frontend/src/app/routePaths.test.mjs`
- Modify: `frontend/src/app/frontendArchitecture.test.mjs`
- Modify: `frontend/src/app/routePaths.ts`
- Modify: `frontend/src/app/RouteContent.tsx`
- Modify: `frontend/src/app/App.tsx`
- Modify: `frontend/src/i18n/resources.ts`
- Create: `frontend/src/features/tutorial/TutorialPage.tsx`

**Interfaces:**
- Consumes: Task 1 visibility functions.
- Produces: `APP_ROUTE_PATHS.tutorial === "/tutorial"`, lazy `TutorialPage`, and separate `NAV_TUTORIAL`.

- [ ] **Step 1: Extend route and architecture tests before production code**

Add `tutorial: "/tutorial"` to literal expectations. Assert that `/TUTORIAL` and `/tutorial/` canonicalize to `/tutorial`, while `/tutorial/unknown` remains unknown. Extend the lazy feature fixture to:

```js
const lazyRouteFeatures = [
  ["grill", "GrillLabPage"],
  ["library", "LibraryPage"],
  ["settings", "SettingsPage"],
  ["timeline", "TimelinePage"],
  ["tutorial", "TutorialPage"],
];
```

Require a separate `NAV_TUTORIAL`, `shell.nav.tutorial`, and `shell.nav.productRebuild`; the test must reject placing tutorial in `NAV_PRIMARY` or `NAV_MANAGEMENT`.

- [ ] **Step 2: Run focused tests and confirm RED**

```bash
cd frontend
node --experimental-strip-types --test src/app/routePaths.test.mjs src/app/frontendArchitecture.test.mjs
```

Expected: FAIL because the route and fifth lazy feature do not exist.

- [ ] **Step 3: Implement the route and shell composition**

Add:

```ts
// routePaths.ts
tutorial: "/tutorial",

// App.tsx
type IconName = "book" | "chat" | "flame" | "board" | "folder" | "sliders";
const NAV_TUTORIAL: NavEntry[] = [
  { to: APP_ROUTE_PATHS.tutorial, labelKey: "shell.nav.productRebuild", icon: "book" },
];
```

Add a book path to the inline icon map. Render the Tutorial heading and nav after Lab and before Management, conditioned by `tutorialNavigationVisible`. Subscribe with `subscribeToTutorialVisibility`. Give tutorial `max-w-[1440px]`, add `PAGE_META`, and hide `ModelSetupBanner` on tutorial because reading is model-independent.

Add bilingual shell copy:

```text
shell.nav.tutorial = 教程 / Tutorial
shell.nav.productRebuild = 产品重构 / Product rebuild
shell.page.tutorial.hint = 从用户需求出发，沿真实源码重构完整 AI 产品 / Rebuild the AI product from user needs through its real source code
```

Add a lazy route in `RouteContent.tsx` and an initial route-owned `TutorialPage` shell that visibly renders “产品重构”; Task 5 replaces its body while preserving the export.

- [ ] **Step 4: Run tests and typecheck**

```bash
cd frontend
node --experimental-strip-types --test src/app/routePaths.test.mjs src/app/frontendArchitecture.test.mjs
npm run typecheck
npm test
```

Expected: all commands PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/app frontend/src/i18n/resources.ts frontend/src/features/tutorial/TutorialPage.tsx
git commit -m "feat: add tutorial route and navigation group"
```

### Task 3: Catalog, phases, deep-link resolution, and search

**Files:**
- Create: `frontend/src/features/tutorial/tutorialPhases.ts`
- Create: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Create: `frontend/src/features/tutorial/tutorialNavigation.ts`
- Create: `frontend/src/features/tutorial/tutorialNavigation.test.mjs`

**Interfaces:**
- Produces: `TutorialPhase`, `TutorialChapter`, `TutorialFlowStep`, `TUTORIAL_PHASES`, `TUTORIAL_CHAPTERS`, `resolveTutorialChapter`, `searchTutorialChapters`, `tutorialChapterHref`.
- Consumers: Tasks 4–7 and the content plan.

- [ ] **Step 1: Write failing pure behavior tests**

```js
test("missing chapter selects the first chapter but an unknown slug stays invalid", () => {
  assert.equal(resolveTutorialChapter(null, chapters).kind, "default");
  assert.equal(resolveTutorialChapter("09-resume-library", chapters).kind, "found");
  assert.deepEqual(resolveTutorialChapter("missing", chapters), {
    kind: "not-found",
    requestedSlug: "missing",
  });
});

test("search normalizes whitespace and matches title summary and tags", () => {
  assert.deepEqual(searchTutorialChapters(chapters, "  MARKDOWN  ").map((item) => item.slug), [
    "09-resume-library",
  ]);
  assert.deepEqual(searchTutorialChapters(chapters, "模型是否介入").map((item) => item.slug), [
    "00-how-to-use",
  ]);
});

test("chapter links use the stable chapter contract", () => {
  assert.equal(tutorialChapterHref("09-resume-library"), "/tutorial?chapter=09-resume-library");
});
```

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialNavigation.test.mjs`

Expected: FAIL because the modules do not exist.

- [ ] **Step 3: Implement stable public types and two real catalog entries**

Define:

```ts
export type TutorialChapterKind = "product" | "foundation" | "engineering";
export type TutorialAiRole = "none" | "optional" | "required";
export type TutorialFlowStep = {
  id: "user" | "frontend" | "api" | "backend" | "ai";
  titleZh: string;
  titleEn: string;
  responsibilityZh: string;
  responsibilityEn: string;
  sourceRefs: readonly string[];
};
```

`TutorialChapter` contains the spec metadata except its Markdown loader, which belongs in `tutorialContent.ts`. Seed `TUTORIAL_CHAPTERS` with `00-how-to-use` and `09-resume-library`, preserving orders 0 and 9. At the platform milestone, chapter 09 depends on chapter 00; the content plan changes that dependency to chapter 05 once the real data-foundation prerequisite exists. `resolveTutorialChapter` distinguishes `default`, `found`, and `not-found`; search matches normalized Chinese/English title, summary, and tags without mutating catalog order.

- [ ] **Step 4: Run tests and typecheck**

```bash
cd frontend
node --experimental-strip-types --test src/features/tutorial/tutorialNavigation.test.mjs
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/tutorial/tutorialPhases.ts frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialNavigation.ts frontend/src/features/tutorial/tutorialNavigation.test.mjs
git commit -m "feat: add tutorial catalog and navigation model"
```

### Task 4: Article Markdown rendering and literal loaders

**Files:**
- Modify: `frontend/src/Markdown.tsx`
- Modify: `frontend/src/MarkdownRenderer.tsx`
- Modify: `frontend/src/index.css`
- Create: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/tutorialContent.test.mjs`
- Create: `frontend/src/features/tutorial/content/00-how-to-use.md`
- Create: `frontend/src/features/tutorial/content/09-resume-library.md`

**Interfaces:**
- Produces: `<Markdown text variant="article" />`, `TUTORIAL_CONTENT_SLUGS`, and `loadTutorialMarkdown(slug): Promise<string>`.
- Consumes: Task 3 chapter slugs.

- [ ] **Step 1: Write failing content and renderer-contract tests**

```js
test("unknown tutorial content rejects instead of showing another article", async () => {
  await assert.rejects(() => loadTutorialMarkdown("missing"), /Unknown tutorial chapter/);
});
```

Add an architecture assertion that `Markdown` accepts `variant?: "compact" | "article"`, defaults to `compact`, and forwards the value. This catches accidentally applying article typography to chat.

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialContent.test.mjs`

Expected: FAIL because the loader does not exist.

- [ ] **Step 3: Implement literal loaders and the article variant**

```ts
const CONTENT_LOADERS: Record<string, () => Promise<{ default: string }>> = {
  "00-how-to-use": () => import("./content/00-how-to-use.md?raw"),
  "09-resume-library": () => import("./content/09-resume-library.md?raw"),
};
```

Export `TUTORIAL_CONTENT_SLUGS` as `Object.freeze(Object.keys(CONTENT_LOADERS))`. Unknown slugs throw `Unknown tutorial chapter: <slug>` before importing. Add `variant="compact"` default to both Markdown components; keep the compact class contract unchanged. The article variant attaches `tutorial-article`, whose CSS uses only semantic tokens for heading hierarchy, paragraphs, lists, tables, code, quotes, and horizontal overflow.

Write both Markdown files as final prose. Chapter 09 must state that PDF/DOCX conversion uses local MarkItDown, `.md/.txt` use `agentmaker.load_file`, the optional LLM classifies family and knowledge points, LLM annotation failure does not roll back text extraction, and scanned PDFs require OCR first.

- [ ] **Step 4: Run full frontend gates**

```bash
cd frontend
npm test
npm run typecheck
npm run build
```

Expected: PASS; existing chat Markdown behavior stays unchanged.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/Markdown.tsx frontend/src/MarkdownRenderer.tsx frontend/src/index.css frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/tutorialContent.test.mjs frontend/src/features/tutorial/content
git commit -m "feat: add tutorial article rendering"
```

### Task 5: Roadmap reader and implementation-flow interaction

**Files:**
- Create: `frontend/src/features/tutorial/TutorialFlow.tsx`
- Replace: `frontend/src/features/tutorial/TutorialPage.tsx`
- Create: `frontend/src/features/tutorial/tutorialPageUx.test.mjs`

**Interfaces:**
- Consumes: catalog, phases, navigation helpers, Markdown loader, and `Markdown variant="article"`.
- Produces: complete `/tutorial` page UI.

- [ ] **Step 1: Write failing UI ownership and accessibility tests**

Following this repository’s source-architecture convention, assert that `TutorialPage` contains `useSearchParams`, a localized search input, `<aside>` and `<article>` landmarks, `aria-current="page"`, not-found and no-results branches, previous/next controls using `tutorialChapterHref`, `<TutorialFlow`, and `<Markdown variant="article"`. Assert that `TutorialFlow` uses semantic `<button type="button">` nodes and an `aria-live="polite"` detail region; this catches replacing keyboard-operable steps with clickable divs.

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialPageUx.test.mjs`

Expected: FAIL because the final reader is absent.

- [ ] **Step 3: Implement `TutorialFlow`**

Use local state initialized to the first flow step. Render 3–5 wrapping step buttons. The selected panel shows localized responsibility and source references. Empty flow returns `null`. Use existing semantic tokens and Tailwind utilities only.

- [ ] **Step 4: Implement `TutorialPage`**

Implement these exact behaviors:

1. `chapter` comes from `useSearchParams`.
2. Missing parameter reads chapter 00 without rewriting the URL; unknown parameter displays a not-found state linking to `/tutorial`.
3. Search filters title, summary, and tags; zero matches offers a clear-search button.
4. The roadmap groups by `phaseId` and uses a `tutorial-roadmap-spine` CSS class.
5. Selecting a chapter writes `{ chapter: slug }`, resets load errors, then scrolls and focuses the article heading.
6. Markdown loading uses a cancelled flag so a slower previous import cannot replace a later selection.
7. Loading uses `role="status"`; failure uses `role="alert"`.
8. Previous/next follow catalog order rather than numeric slug arithmetic.
9. English chrome displays a note that formal article bodies are currently Chinese.

- [ ] **Step 5: Run focused and complete tests**

```bash
cd frontend
node --experimental-strip-types --test src/features/tutorial/tutorialPageUx.test.mjs src/features/tutorial/tutorialNavigation.test.mjs
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/features/tutorial/TutorialFlow.tsx frontend/src/features/tutorial/TutorialPage.tsx frontend/src/features/tutorial/tutorialPageUx.test.mjs frontend/src/index.css
git commit -m "feat: build tutorial roadmap reader"
```

### Task 6: Settings visibility switch

**Files:**
- Create: `frontend/src/features/tutorial/TutorialVisibilitySettingsSection.tsx`
- Modify: `frontend/src/features/settings/SettingsPage.tsx`
- Modify: `frontend/src/features/settings/settingsPageUx.test.mjs`

**Interfaces:**
- Consumes: Task 1 visibility preference.
- Produces: Appearance section `settings-tutorial` and deep link `?section=tutorial`.

- [ ] **Step 1: Write failing Settings ownership tests**

Require `SECTION_PAGE.tutorial === "appearance"`, `<TutorialVisibilitySettingsSection />` after `<GrillVisibilitySettingsSection />`, section id `settings-tutorial`, bilingual switch label, and a direct `/tutorial` link when hidden.

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/settings/settingsPageUx.test.mjs`

Expected: FAIL because the component is absent.

- [ ] **Step 3: Implement the Settings component**

Use neutral/info styling rather than Experimental ember styling. Exact copy contracts:

```text
教程显示 / Tutorial visibility
在导航中显示教程 / Show Tutorial in navigation
隐藏入口不会删除教程内容，直接链接仍可访问。
Hiding the entry does not delete tutorial content; direct links remain available.
仍然进入产品重构 / Open Product rebuild anyway
```

On storage failure, retain current visible state and show an alert. Add `tutorial: "appearance"` to `SECTION_PAGE` and render the component after Grill visibility.

- [ ] **Step 4: Run tests and typecheck**

```bash
cd frontend
node --experimental-strip-types --test src/features/settings/settingsPageUx.test.mjs src/features/tutorial/tutorialVisibilityPreference.test.mjs
npm test
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/tutorial/TutorialVisibilitySettingsSection.tsx frontend/src/features/settings/SettingsPage.tsx frontend/src/features/settings/settingsPageUx.test.mjs
git commit -m "feat: add tutorial visibility setting"
```

### Task 7: Production chunk and package integration

**Files:**
- Modify: `frontend/test/built-routes.test.mjs`
- Modify: `frontend/src/app/frontendArchitecture.test.mjs` if an exact count still says four route groups.

**Interfaces:**
- Consumes: complete tutorial platform.
- Produces: verified deferred tutorial route/content in the production graph.

- [ ] **Step 1: Write failing production graph expectations**

Add `tutorial/TutorialPage` to `routePages`; rename diagnostics from four to five route groups. Assert TutorialPage is a dynamic entry absent from the initial graph. Assert the two Markdown modules and their article text are absent from the initial entry graph. The required observable boundary is deferred tutorial content; do not require one output chunk per article.

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --test test/built-routes.test.mjs`

Expected: FAIL until the build inventory recognizes tutorial.

- [ ] **Step 3: Make only the minimal graph correction**

If Vite inlines small raw assets into the TutorialPage chunk, accept that as long as content remains outside the initial graph. Do not introduce `manualChunks`, prefetch, or preload.

- [ ] **Step 4: Run the complete platform gate**

```bash
cd frontend
npm test
npm run typecheck
npm run build

cd ../backend
uv run pytest
```

Expected: all commands PASS with zero failures.

- [ ] **Step 5: Commit**

```bash
git add frontend/test/built-routes.test.mjs frontend/src/app/frontendArchitecture.test.mjs
git commit -m "test: verify deferred tutorial build"
```

### Task 8: Platform visual and accessibility acceptance

**Files:**
- Modify only when a browser-observed defect has a failing regression test: files from Tasks 2, 4, 5, or 6.

**Interfaces:**
- Consumes: built tutorial platform.
- Produces: screenshot-backed desktop/mobile/theme acceptance evidence.

- [ ] **Step 1: Start the real app**

Run from repository root: `./start.command`

Expected: the app becomes reachable on the printed localhost URL.

- [ ] **Step 2: Inspect required real-browser states**

Verify wide expanded/collapsed sidebar, 375px and 768px widths, light/cool/dark themes, Chinese/English chrome, valid and invalid chapter deep links, search hit/no-result, keyboard flow-step selection, Settings hide/show, and browser back/forward.

- [ ] **Step 3: Reproduce every defect with a failing automated test before editing**

Use the nearest Task 1–7 test, watch the expected failure, implement the minimal correction, then run the focused test to green.

- [ ] **Step 4: Re-run the complete platform gate**

Repeat Task 7’s four commands and preserve the fresh output for final reporting.

- [ ] **Step 5: Commit verified acceptance fixes, if any**

```bash
git add frontend
git commit -m "fix: polish tutorial platform acceptance"
```
