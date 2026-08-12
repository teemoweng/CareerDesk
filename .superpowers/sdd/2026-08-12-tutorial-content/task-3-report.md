# Task 3 report — Phase 1 deterministic local MVP

## Scope delivered

- Registered the complete Phase 1 learning path in catalog order: app shell, local data foundation, application board, application detail, workbook import, and resume library.
- Added five substantive formal Chinese chapters (`04`–`08`) and expanded chapter `09`; every article follows the common ten-section product-manager teaching contract and connects user value, PRD reconstruction, real implementation flow, failure/security boundaries, testing, and source evidence.
- Added exact literal Vite raw loaders for chapters `04`–`08` and changed chapter `09`'s dependency from the seed chapter to `05-local-data-foundation`.
- Added rich catalog flow cards and source references for the frontend shell, SQLite platform, application board/detail, workbook import, and resume pipeline.

## Key factual boundaries taught

- SQLite is the authoritative local record; `derived.db` is rebuildable derived state and is excluded from authoritative backup semantics.
- Schema version 28 is fresh-only: a fresh database may initialize at v28, while an older nonzero schema is refused instead of being silently migrated.
- Workbook import separates deterministic standard-header/canonical parsing from optional model fallback for nonstandard material; proposal creation is not persistence, and only explicit confirmation writes applications.
- Resume upload documents the observed job stages `queued → extracting → parsing → completed/failed`. `saving` is declared in the type surface but is not emitted by the current worker, so the article does not present it as a real runtime stage.
- Local MarkItDown extraction and optional LLM normalization are separate branches; the library remains useful without a model for supported local conversions.

## Evidence reviewed

- Shell and routing: `frontend/src/app/App.tsx`, `frontend/src/app/routePaths.ts`, `frontend/src/i18n/resources.ts`, `frontend/src/styles.css`.
- Database: `backend/src/careerdesk/platform/database/connection.py`, `schema.py`, `migrations.py`, `schema_manifest.json`, backup services and tests.
- Applications: board/detail pages and APIs, application endpoints, repository, service, models, stage-history logic, and feature tests.
- Workbook import: upload endpoints, workbook parsing service, Agent tool, proposal types, page confirmation flow, and endpoint/service tests.
- Resume library: page/API, uploads endpoint, extraction/normalization service, repository, upload worker/jobs, model contract, and resume tests.
- The complete content plan, design specification, Task 3 brief, current catalog/loaders, chapter 03 dependency conventions, and existing chapter 09.

## TDD evidence

The Phase 1 catalog/dependency contract was added before catalog implementation.

RED focused result: 4 tests, 3 passed and 1 failed. The failure showed that chapters `04`–`08` were absent and chapter `09` still depended on `00-how-to-use`.

GREEN focused result: 4/4 passed after registering the six Phase 1 chapters, their dependencies, source references, flows, and literal loaders.

The full suite then exposed two permitted seed hardcodings in `tutorialNavigation.test.mjs` and `tutorialContent.test.mjs`. Their exact expected catalog/loader snapshots were expanded to the now-formal `00`–`09` surface; no broader production code changed for those failures.

## Verification

- Full frontend suite: 451/451 passed.
- TypeScript: `npm run typecheck` passed.
- Production build: 424 modules transformed; chapters `04`–`09` were emitted as separate lazy chunks.
- Production build tests: 6/6 passed, including deferred-route/article graph and license inventory checks.
- Production headless render at `/#/tutorial?chapter=08-workbook-import` displayed the product-reconstruction shell, Phase 1 roadmap, article title, all ten required headings, standard-header content, and workbook safety limits from the built chunks.
- `git diff --check`: recorded after the final report edit.

## Files changed

- `frontend/src/features/tutorial/tutorialCatalog.ts`
- `frontend/src/features/tutorial/tutorialContent.ts`
- `frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs`
- `frontend/src/features/tutorial/tutorialNavigation.test.mjs`
- `frontend/src/features/tutorial/tutorialContent.test.mjs`
- `frontend/src/features/tutorial/content/04-app-shell.md`
- `frontend/src/features/tutorial/content/05-local-data-foundation.md`
- `frontend/src/features/tutorial/content/06-application-board.md`
- `frontend/src/features/tutorial/content/07-application-detail.md`
- `frontend/src/features/tutorial/content/08-workbook-import.md`
- `frontend/src/features/tutorial/content/09-resume-library.md`

## Residual scope

This task intentionally stops at the deterministic local MVP. Structured AI workflows, research, Agent orchestration, memory/RAG, interview learning, and desktop release remain in later content-plan phases.

## Review fix round 1

The first review found one important execution-boundary conflation and two catalog-evidence inaccuracies.

Chapter 07 now separates three contracts throughout its PRD, implementation, testing, metrics, and PM takeaways:

- Detail-page edits call the fine-grained `/api/timeline/applications/...` HTTP endpoints, then `repository/timeline.py` performs revision/fingerprint CAS and returns a new detail. This path does not create an `application_update` operation, show a trusted-immediate receipt, or provide general undo.
- An explicit natural-language correction through the Agent calls the `update_application` tool in `manage_timeline.py`; `operations/update.py` records the persistent operation, and `TrustedImmediateOperationsPanel` loads its durable receipt and offers conditional undo when the projection and dependencies still match.
- Delete, merge, and review undo remain separate high-risk preview/confirmation paths and are not evidence that every direct detail edit is undoable.

The obsolete manual acceptance step “edit in detail, then immediately undo” was replaced by two distinct checks: direct edits must produce no generic receipt/undo, while Agent updates must produce a durable chat receipt and obey conditional undo.

The workbook catalog card now states both real limits: parsing reads at most 1,000 data rows, retains/proposes at most 200 valid candidates, and counts the rest as skipped. The chapter 07 and 08 API flow nodes now cite `applications/api.py` for HTTP contracts; repository/parser evidence moved to their backend nodes.

Two focused assertions were written first. RED result: 6 tests, 4 passed and 2 failed on the conflated chapter text and incorrect catalog node references/row wording. GREEN focused result: 6/6 passed.

Fresh verification after the fixes:

- Full frontend suite: 453/453 passed.
- TypeScript: `npm run typecheck` passed.
- Production build: 424 modules transformed; chapter 07 remained a deferred article chunk.
- Production build tests: 6/6 passed.
- `git diff --check`: passed before commit.
