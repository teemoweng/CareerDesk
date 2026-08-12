# CareerDesk Complete Tutorial Content Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand the tutorial platform from two seed chapters to 38 substantive Chinese chapters that reconstruct every CareerDesk user function, invisible foundation, AI/Agent/RAG mechanism, and delivery safeguard from a product-manager perspective.

**Architecture:** `tutorialCatalog.ts` is the metadata and dependency source of truth; `tutorialContent.ts` owns one literal loader per Markdown file. Articles are authored in dependency order and follow one evidence-backed template. Automated integrity checks validate catalog/loader/file/source-reference relationships while editorial accuracy is verified by targeted source review and real rendering.

**Tech Stack:** Markdown, TypeScript catalog metadata, Vite raw imports, Node test runner, CareerDesk 1.0.2 source at commit `4306cfcce1609b0234ab3a6859cc299ca1206a45`.

## Global Constraints

- Follow `docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md` and the completed platform plan.
- The sequence is a clearly labeled pedagogical reconstruction, never a claim about the author’s historical development order.
- Every feature article answers: what it is, product design, deterministic implementation, AI involvement, and validation/iteration.
- Every foundation article names the user functions it enables before explaining technology.
- Every factual claim must be supported by current source, tests, config, README, or release tooling.
- Do not call ordinary model use an Agent; distinguish structured AI tasks, Agent, Tool, Skill, and RAG.
- State that current RAG searches conversation history only; resumes, JDs, roles, and reports use structured storage and dedicated query tools.
- State that Azure is not a first-class provider in this source baseline.
- State that current database evolution is fresh-only rather than a general schema migration chain.
- Chinese body content is formal; English chrome/summary metadata is concise and honest about Chinese-only bodies.
- No chapter may contain incomplete-work markers, empty headings, invented quotes, or fabricated version history.
- Human prose is reviewed editorially; tests protect loader, source-link, catalog, dependency, and required-section behavior.

## Required Article Template

Every numbered Markdown file uses these headings in this order:

```markdown
# NN 标题

> 一句话解释：这一章说明一个用户功能为什么存在，以及它如何从界面走到数据与 AI。
>
> 本章性质：教学性重构 / 源码事实（明确区分）

## 1. 它解决什么问题
## 2. PRD 重构
## 3. 用户怎么使用
## 4. 实现总览
## 5. 普通软件部分怎么实现
## 6. AI 在哪里介入
## 7. 数据、失败与安全边界
## 8. 如何测试和评估
## 9. AI 产品经理应该掌握什么
## 10. 关键源码索引
```

For a foundation/engineering article, section 1 is titled `它支撑了哪些用户功能`; the remaining numbered sections stay present. When AI is absent, section 6 explicitly explains why deterministic software is the correct choice.

---

### Task 1: Content integrity gate for registered chapters

**Files:**
- Create: `frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs`
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`

**Interfaces:**
- Consumes: platform types and `TUTORIAL_CONTENT_SLUGS`.
- Produces: a test that reads the real Markdown and source paths for every chapter currently registered.

- [ ] **Step 1: Write the failing integrity test**

The test must independently assert:

```js
assert.equal(new Set(TUTORIAL_CHAPTERS.map((chapter) => chapter.slug)).size,
  TUTORIAL_CHAPTERS.length);
assert.equal(new Set(TUTORIAL_CHAPTERS.map((chapter) => chapter.order)).size,
  TUTORIAL_CHAPTERS.length);
assert.deepEqual([...TUTORIAL_CONTENT_SLUGS].sort(),
  TUTORIAL_CHAPTERS.map((chapter) => chapter.slug).sort());
```

For each registered chapter, assert phase exists; every dependency exists and has a lower order; `sourceRefs` is non-empty; every sourceRef resolves under repository root and is a regular file; Markdown exists and contains the required headings for its `kind`. Reject incomplete-work markers with an expression assembled from `"T" + "BD"`, `"TO" + "DO"`, and Chinese forms such as `待(?:补充|完善)`.

- [ ] **Step 2: Run and confirm RED**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialContentIntegrity.test.mjs`

Expected: FAIL if either seed chapter lacks required headings or a source path. If it passes immediately, deliberately change one fixture sourceRef to `missing.py`, observe the expected failure, restore it, and continue.

- [ ] **Step 3: Implement the generic integrity audit and make both seed chapters green**

Resolve content paths as `content/${chapter.slug}.md`. Use the repository root derived from `import.meta.url`, not process working directory. Validate seed dependencies and source refs without hard-coding their count.

- [ ] **Step 4: Run focused and full tests**

```bash
cd frontend
node --experimental-strip-types --test src/features/tutorial/tutorialContentIntegrity.test.mjs
npm test
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs frontend/src/features/tutorial/content/00-how-to-use.md frontend/src/features/tutorial/content/09-resume-library.md
git commit -m "test: audit registered tutorial content"
```

The following stable slugs are added phase-by-phase together with their Markdown files and literal loaders, so the branch remains buildable after every task:

Use these stable slugs and orders exactly:

```text
00-how-to-use
01-user-problem
02-prd-mvp
03-feature-map
04-app-shell
05-local-data-foundation
06-application-board
07-application-detail
08-workbook-import
09-resume-library
10-model-network-settings
11-structured-ai-tasks
12-resume-ai-parsing
13-company-role-research
14-resume-adaptation
15-question-set-generation
16-career-assistant-chat
17-agent-assembly
18-tools-skills
19-safe-agent-actions
20-agent-manages-applications
21-agent-records-reviews
22-conversation-memory
23-conversation-rag
24-preferences-personal-state
25-knowledge-journal-context
26-question-bank-progress
27-grill-state-machine
28-answer-evaluation-replay
29-privacy-offline-policy
30-background-jobs-reliability
31-input-security-trust
32-tracing-evals-tests
33-backup-migration-maintenance
34-desktop-packaging-release
35-end-to-end-map
36-ai-pm-checklist
37-customization-guide
```

Dependencies normally point to the immediately preceding learning prerequisite. Exceptions are fixed as follows: `09` depends on `05`; `12` on `09` and `11`; `14` on `09`, `10`, `11`, and `13`; `15` on `09`, `10`, and `11`; `17` on `16`; `18` on `17`; `19` on `07`, `17`, and `18`; `23` on `22`; `27` on `15` and `26`; `35` on phase-closing chapters `03`, `09`, `15`, `21`, `25`, `28`, and `34`.

### Task 2: Phase 0 — product opportunity, PRD, and feature map

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Expand: `frontend/src/features/tutorial/content/00-how-to-use.md`
- Create: `frontend/src/features/tutorial/content/01-user-problem.md`
- Create: `frontend/src/features/tutorial/content/02-prd-mvp.md`
- Create: `frontend/src/features/tutorial/content/03-feature-map.md`

**Interfaces:**
- Produces: the learning contract and pedagogical product reconstruction used by every later article.

- [ ] **Step 1: Author the four complete articles**

Append catalog entries and literal loaders for `01-user-problem`, `02-prd-mvp`, and `03-feature-map` in the same edit as their files. Keep order 0–3 and all phase-0 dependencies valid.

Evidence map:

```text
00 → README.md; docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md
01 → README.md; frontend/src/i18n/resources.ts
02 → README.md; frontend/src/app/App.tsx; backend/src/careerdesk/bootstrap/app.py
03 → frontend/src/app/routePaths.ts; backend/src/careerdesk/bootstrap/app.py; backend/src/careerdesk/platform/database/schema.py
```

Article 01 reconstructs the target user as a job seeker managing fragmented applications, documents, preparation, and emotional load. Article 02 separates MVP/non-goals: local workspace, not auto-apply SaaS; tracker usable without a model; AI added only where semantic reasoning is valuable. Article 03 contains the complete dependency map from Settings/data → resume/role → research/adaptation/question sets → Agent → memory/RAG → packaging.

- [ ] **Step 2: Run the integrity gate and inspect only Phase 0 failures**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialContentIntegrity.test.mjs`

Expected: every registered Phase 0 article and existing chapter 09 passes.

- [ ] **Step 3: Render Phase 0 in the app and review prose**

Open `/tutorial?chapter=03-feature-map`; verify tables, code blocks, and long dependency lines do not overflow. Remove claims that sound like historical fact unless explicitly labeled teaching reconstruction.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/0{0,1,2,3}-*.md
git commit -m "docs: add product and MVP tutorial phase"
```

### Task 3: Phase 1 — deterministic local MVP

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/04-app-shell.md`
- Create: `frontend/src/features/tutorial/content/05-local-data-foundation.md`
- Create: `frontend/src/features/tutorial/content/06-application-board.md`
- Create: `frontend/src/features/tutorial/content/07-application-detail.md`
- Create: `frontend/src/features/tutorial/content/08-workbook-import.md`
- Expand: `frontend/src/features/tutorial/content/09-resume-library.md`

**Interfaces:**
- Produces: the complete no-model product foundation and resume vertical slice.

- [ ] **Step 1: Author chapters 04–09 using this evidence map**

Append catalog entries and literal loaders for chapters 04–08; chapter 09 already exists and is expanded rather than duplicated.

```text
04 → frontend/src/app/App.tsx; RouteContent.tsx; routePaths.ts; i18n/resources.ts; features/theme/*
05 → backend/src/careerdesk/bootstrap/app.py; core/paths.py; auth.py; platform/database/schema.py; connection.py
06 → frontend/src/features/timeline/TimelinePage.tsx; backend/src/careerdesk/features/applications/api.py; repository/board.py
07 → TimelinePage.tsx; applications/service.py; repository/timeline.py; operations/update.py; delete.py; merge.py
08 → TimelineWorkbookImportDialog.tsx; applications/workbook_intake.py; repository/intake.py; agentic/tools/manage_jobs.py
09 → LibraryPage.tsx; resumes/api.py; service.py; jobs.py; repository.py; platform/storage/documents.py; uploads.py
```

Chapter 05 explicitly states SQLite is the authority, `derived.db` is rebuildable, and schema v28 is fresh-only rather than a conventional migration chain. Chapter 08 distinguishes deterministic standard workbook parsing from model fallback for nonstandard text. Chapter 09 retains the verified MarkItDown/optional-LLM distinction, documents the observed queued → extracting → parsing → completed/failed path, explains that `saving` is declared but not currently emitted by the upload API path, and changes its catalog dependency from the platform seed’s chapter 00 to the real prerequisite `05-local-data-foundation`.

- [ ] **Step 2: Run integrity and frontend build**

```bash
cd frontend
node --experimental-strip-types --test src/features/tutorial/tutorialContentIntegrity.test.mjs
npm run build
```

Expected: every registered chapter through 09 passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/0{4,5,6,7,8,9}-*.md
git commit -m "docs: add deterministic MVP tutorial phase"
```

### Task 4: Phase 2 — reliable AI vertical workflows

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/10-model-network-settings.md`
- Create: `frontend/src/features/tutorial/content/11-structured-ai-tasks.md`
- Create: `frontend/src/features/tutorial/content/12-resume-ai-parsing.md`
- Create: `frontend/src/features/tutorial/content/13-company-role-research.md`
- Create: `frontend/src/features/tutorial/content/14-resume-adaptation.md`
- Create: `frontend/src/features/tutorial/content/15-question-set-generation.md`

**Interfaces:**
- Produces: model platform and closed AI workflow explanations that precede Agent assembly.

- [ ] **Step 1: Author chapters 10–15 with exact evidence**

Append six catalog entries and six literal loaders together with the six files.

```text
10 → frontend/src/features/settings/SettingsPage.tsx; backend/src/careerdesk/platform/ai/providers.py; client.py; credentials.py; core/config.py
11 → backend/src/careerdesk/platform/ai/structured_tasks.py; backend/tests/platform/ai/test_structured_tasks.py; backend/tests/architecture/test_structured_output_inventory.py
12 → backend/src/careerdesk/features/resumes/ai_tasks.py; ai_models.py; service.py; tests/test_resume_ai_tasks.py
13 → backend/src/careerdesk/features/research/{service,providers,fetcher,materials,queries,ai_tasks,repository}.py
14 → frontend/src/features/resume-adaptation/ResumeAdaptationPanel.tsx; backend/src/careerdesk/orchestration/application_prep/{adaptation,adaptation_workflow,ai_tasks,service}.py
15 → frontend/src/features/grill/GrillLabPage.tsx; backend/src/careerdesk/orchestration/interview_generation/{api,workflow,ai_tasks}.py
```

Chapter 10 lists supported provider families from code and says Azure is not first-class. Chapter 11 explains schema-bound one-shot AI tasks, context preflight, output budget, validation retry, and error sanitization. Chapters 12–15 state deterministic inputs, model inputs/outputs, host-side validation, publish boundary, cache/fingerprint, and user-visible fallback.

- [ ] **Step 2: Run integrity and build**

Expected: every registered chapter through 15 passes with no source/path failure.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{10,11,12,13,14,15}-*.md
git commit -m "docs: add reliable AI workflow tutorial phase"
```

### Task 5: Phase 3 — Agent product and safe actions

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/16-career-assistant-chat.md`
- Create: `frontend/src/features/tutorial/content/17-agent-assembly.md`
- Create: `frontend/src/features/tutorial/content/18-tools-skills.md`
- Create: `frontend/src/features/tutorial/content/19-safe-agent-actions.md`
- Create: `frontend/src/features/tutorial/content/20-agent-manages-applications.md`
- Create: `frontend/src/features/tutorial/content/21-agent-records-reviews.md`

**Interfaces:**
- Produces: accurate boundary between chat UI, Agent runtime, tools, skills, and guarded writes.

- [ ] **Step 1: Author chapters 16–21 with exact evidence**

Append six catalog entries and six literal loaders together with their Markdown files.

```text
16 → frontend/src/features/chat/{ChatPage,chatApi,chatUiActions,proposalPanelRegistry}.tsx/ts; orchestration/assistant/{api,service,ledger,turn_cancellation}.py
17 → agentic/agents/career_assistant/{factory,prompt,policy,toolset}.py; orchestration/assistant/service.py
18 → agentic/runtime/{tool_registry,skill_loader}.py; agentic/tools/*.py; agentic/skills/*/SKILL.md
19 → agentic/tools/request_proposal_write_fence.py; frontend/src/features/operations/*; applications/operations/*; reviews/operations/*
20 → agentic/tools/{manage_jobs,manage_timeline,query_timeline,request_application_prep}.py
21 → agentic/tools/{record_review,manage_review}.py; features/reviews/{service,repository,operations}.py
```

Chapter 16 explains SSE events, uploads, recovery, cancellation, and turn ledger. Chapter 17 names AgentMaker as an external dependency and shows assembly rather than claiming Agent is a model. Chapter 18 distinguishes Tool from Skill. Chapter 19 distinguishes read query, trusted immediate command, and confirmation proposal; explain idempotency, CAS, write fence, and truthful completion receipt. Chapters 20–21 trace concrete Agent flows into deterministic services and UI confirmation cards.

- [ ] **Step 2: Run integrity and build**

Expected: every registered chapter through 21 passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{16,17,18,19,20,21}-*.md
git commit -m "docs: add agent product tutorial phase"
```

### Task 6: Phase 4 — memory, RAG, preference, and context

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/22-conversation-memory.md`
- Create: `frontend/src/features/tutorial/content/23-conversation-rag.md`
- Create: `frontend/src/features/tutorial/content/24-preferences-personal-state.md`
- Create: `frontend/src/features/tutorial/content/25-knowledge-journal-context.md`

**Interfaces:**
- Produces: accurate memory/retrieval scope and persistent-personalization explanation.

- [ ] **Step 1: Author chapters 22–25 with exact evidence**

Append four catalog entries and four literal loaders together with their Markdown files.

```text
22 → agentic/memory/conversation.py; agentic/agents/career_assistant/policy.py; orchestration/assistant/service.py
23 → agentic/memory/conversation.py; platform/ai/retrieval.py; agentic/tools/conversation_search.py; features/settings/api.py
24 → frontend/src/features/preferences/*; backend/src/careerdesk/features/preferences/*; features/personal_state/*; agentic/tools/preferences.py
25 → backend/src/careerdesk/features/{knowledge,journal,personal_state}/*; agentic/tools/query_study.py
```

Chapter 23 must say: FTS5 always works offline; optional hybrid retrieval uses official OpenAI `text-embedding-3-small` only after explicit authorization; derived indexes live in `derived.db`; current RAG searches conversation history only; roles/resumes/JDs/research remain authoritative structured data queried by dedicated tools.

- [ ] **Step 2: Run integrity and build**

Expected: every registered chapter through 25 passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{22,23,24,25}-*.md
git commit -m "docs: add memory and RAG tutorial phase"
```

### Task 7: Phase 5 — interview learning loop

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/26-question-bank-progress.md`
- Create: `frontend/src/features/tutorial/content/27-grill-state-machine.md`
- Create: `frontend/src/features/tutorial/content/28-answer-evaluation-replay.md`

**Interfaces:**
- Produces: question-generation-to-practice-to-feedback closed-loop explanation.

- [ ] **Step 1: Author chapters 26–28 with exact evidence**

Append three catalog entries and three literal loaders together with their Markdown files.

```text
26 → frontend/src/features/questions/QuestionsPage.tsx; backend/src/careerdesk/features/questions/{api,service,repository,sets}.py
27 → frontend/src/features/grill/{GrillLabPage,GrillPage,grillApi}.tsx/ts; backend/src/careerdesk/features/grill/{api,service,repository}.py
28 → backend/src/careerdesk/features/grill/{ai_tasks,ai_models,service}.py; frontend/src/features/grill/grillReplayPresentation.ts
```

Chapter 27 models start/answer/skip/suspend/resume/complete as a state machine and explains why UI visibility is not authorization. Chapter 28 distinguishes adaptive follow-up, scoring contract, summary/finalize, immutable history, and fallback when a reliable answer guide is unavailable.

- [ ] **Step 2: Run integrity and build**

Expected: every registered chapter through 28 passes.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{26,27,28}-*.md
git commit -m "docs: add interview learning-loop tutorial phase"
```

### Task 8: Phase 6 — production engineering and release

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/29-privacy-offline-policy.md`
- Create: `frontend/src/features/tutorial/content/30-background-jobs-reliability.md`
- Create: `frontend/src/features/tutorial/content/31-input-security-trust.md`
- Create: `frontend/src/features/tutorial/content/32-tracing-evals-tests.md`
- Create: `frontend/src/features/tutorial/content/33-backup-migration-maintenance.md`
- Create: `frontend/src/features/tutorial/content/34-desktop-packaging-release.md`

**Interfaces:**
- Produces: the path from local prototype to testable distributable software.

- [ ] **Step 1: Author chapters 29–34 with exact evidence**

Append six catalog entries and six literal loaders together with their Markdown files.

```text
29 → frontend/src/features/settings/outboundPolicy.ts; backend/src/careerdesk/platform/ai/client.py; features/settings/service.py
30 → resumes/jobs.py; application_prep/commands.py; interview_generation/workflow.py; assistant/ledger.py; services/recovery.py; runtime/instance_lock.py
31 → platform/storage/{uploads,documents,private}.py; platform/http/*; auth.py; feature ai_tasks.py prompt-injection rules
32 → platform/ai/tracing.py; ai-evals/{run,evaluator,cases}; backend/tests; frontend/src/**/*.test.mjs
33 → platform/database/backup.py; bootstrap/cli.py; platform/storage/location.py; orchestration/maintenance/*; schema.py
34 → frontend/vite.config.ts; backend/hatch_build.py; desktop/*; Dockerfile; .github/workflows/unsigned-release.yml; scripts/*smoke*
```

Chapter 29 distinguishes strict offline from individual model/search/embedding permissions. Chapter 30 explains in-process background tasks are suitable for a single-worker desktop app and identifies the multi-worker limitation. Chapter 31 covers upload limits, archive bombs, SSRF, Prompt injection, tenant/user boundary, Host/Origin, and problem details. Chapter 32 distinguishes metadata-only trace, hermetic tests, and opt-in real-model eval. Chapter 33 states backup/restore and storage relocation exist but general old-schema migration does not. Chapter 34 traces Vite → FastAPI static hosting → wheel/PyInstaller/pywebview/Docker/release smoke.

- [ ] **Step 2: Run integrity, full frontend tests, and build**

Expected: every registered chapter through 34 passes and all code tests remain green.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{29,30,31,32,33,34}-*.md
git commit -m "docs: add production engineering tutorial phase"
```

### Task 9: Phase 7 — synthesis and customization

**Files:**
- Modify: `frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs`
- Modify: `frontend/src/features/tutorial/tutorialCatalog.ts`
- Modify: `frontend/src/features/tutorial/tutorialContent.ts`
- Create: `frontend/src/features/tutorial/content/35-end-to-end-map.md`
- Create: `frontend/src/features/tutorial/content/36-ai-pm-checklist.md`
- Create: `frontend/src/features/tutorial/content/37-customization-guide.md`

**Interfaces:**
- Produces: final whole-product map, reusable decision framework, and concrete extension guide.

- [ ] **Step 1: Tighten the integrity test to the final delivery contract**

Add exact final assertions before the final three entries exist:

```js
assert.equal(TUTORIAL_CHAPTERS.length, 38);
assert.deepEqual(TUTORIAL_CHAPTERS.map((chapter) => chapter.order),
  Array.from({ length: 38 }, (_, index) => index));
```

Run the focused test and confirm RED: it sees 35 chapters rather than 38.

- [ ] **Step 2: Author the three synthesis chapters and register them**

Append entries and literal loaders for chapters 35–37 together with their Markdown files.

Evidence map:

```text
35 → tutorialCatalog.ts plus representative app/bootstrap/database/agent/memory files
36 → docs/superpowers/specs/2026-08-12-feature-driven-tutorial-design.md; frontend/src/features/tutorial/tutorialCatalog.ts; expressed as a reusable checklist rather than new source claims
37 → CONTRIBUTING.md; frontend/src/app/*; backend/src/careerdesk/bootstrap/app.py; feature folder patterns; tests/test_backend_boundaries.py; frontend/src/features/featureApiArchitecture.test.mjs
```

Chapter 35 includes one product-wide flow from user action to frontend/API/service/data/AI and labels optional branches. Chapter 36 provides a practical AI PM checklist for problem, deterministic baseline, model need, data, evaluation, latency, cost, privacy, fallback, and iteration. Chapter 37 gives a repeatable customization sequence: write user story and acceptance criteria, select a vertical slice, add contract/service/UI, decide AI boundary, add tests/eval, verify build, then commit—without prescribing a speculative feature.

- [ ] **Step 3: Run the integrity gate and confirm GREEN**

Run: `cd frontend && node --experimental-strip-types --test src/features/tutorial/tutorialContentIntegrity.test.mjs`

Expected: PASS for all 38 articles, loaders, dependencies, required headings, source paths, and incomplete-marker scan.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs frontend/src/features/tutorial/tutorialCatalog.ts frontend/src/features/tutorial/tutorialContent.ts frontend/src/features/tutorial/content/{35,36,37}-*.md
git commit -m "docs: complete tutorial synthesis and customization"
```

### Task 10: Full content acceptance and final gate

**Files:**
- Modify only for verified factual, rendering, accessibility, or integrity defects.

**Interfaces:**
- Consumes: all 38 chapters and platform.
- Produces: final deliverable evidence.

- [ ] **Step 1: Run automated gates**

```bash
cd frontend
npm test
npm run typecheck
npm run build

cd ../backend
uv run pytest
```

Expected: zero failures.

- [ ] **Step 2: Run a factual four-chapter audit against source**

Independently re-open and compare:

```text
09 Resume Library → documents.py, resumes/api.py, service.py
18 Tool and Skill → toolset.py, tool_registry.py, skill_loader.py
23 Conversation RAG → conversation.py, retrieval.py, conversation_search.py
34 Desktop Packaging → hatch_build.py, desktop/*, Dockerfile, release workflow
```

Correct any unsupported statement; do not weaken accurate caveats.

- [ ] **Step 3: Run real-browser content acceptance**

Open chapters 00, 03, 09, 14, 18, 23, 31, 34, 35, and 37. Check search, previous/next, deep links, long tables/code, dark theme, 375px width, keyboard focus, and no console errors.

- [ ] **Step 4: Re-run all automated gates after the final correction**

The fresh run, not an earlier phase run, is the completion evidence.

- [ ] **Step 5: Commit final verified corrections**

```bash
git add frontend docs
git commit -m "docs: verify complete CareerDesk tutorial"
```
