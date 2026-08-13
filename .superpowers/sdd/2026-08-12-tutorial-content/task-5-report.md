# Task 5 Report: Agent product tutorial phase

## Implementation

- Registered phase-3 chapters 16–21 in the tutorial catalog with exact learning dependencies, bilingual summaries, tags, implementation flows, and repository-backed source references.
- Added literal Markdown loaders for all six chapters.
- Authored six complete Chinese AI product manager chapters covering the chat transport and durable turn lifecycle, AgentMaker assembly, Tool versus Skill, guarded Agent actions, application management, and review recording.
- Kept the product boundaries explicit. SSE presentation is separated from ledger truth; a model is separated from the assembled Agent; Skill guidance is separated from Tool authority; read, trusted immediate write, and proposal write effects are separately described.
- Documented the current safety mechanisms including idempotent command identities, request digests, attempt ownership, compare-and-swap, request proposal write fence, host-issued authority fields, verified receipts, truthful completion claims, cooperative cancellation, and unknown outcomes.
- Traced application and review intents through concrete tools into deterministic services, database transactions, proposal decisions, UI actions, and operation cards.
- Extended the loader, catalog-integrity, phase-order, and navigation snapshot tests for the new phase.

## Files

- `frontend/src/features/tutorial/tutorialCatalog.ts`
- `frontend/src/features/tutorial/tutorialContent.ts`
- `frontend/src/features/tutorial/tutorialContent.test.mjs`
- `frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs`
- `frontend/src/features/tutorial/tutorialNavigation.test.mjs`
- `frontend/src/features/tutorial/content/16-career-assistant-chat.md`
- `frontend/src/features/tutorial/content/17-agent-assembly.md`
- `frontend/src/features/tutorial/content/18-tools-skills.md`
- `frontend/src/features/tutorial/content/19-safe-agent-actions.md`
- `frontend/src/features/tutorial/content/20-agent-manages-applications.md`
- `frontend/src/features/tutorial/content/21-agent-records-reviews.md`

## RED evidence

The loader and phase-3 catalog expectations were added before the production entries and Markdown files.

```bash
cd frontend
node --experimental-strip-types --test \
  src/features/tutorial/tutorialContent.test.mjs \
  src/features/tutorial/tutorialContentIntegrity.test.mjs
```

Result:

```text
tests 11
pass 9
fail 2
missing literal loaders for chapters 16–21
phase-3 chapter metadata was empty
```

The first full frontend run then exposed one additional stale navigation snapshot that ended at chapter 15. The snapshot was expanded to cover the same six phase-3 chapters and their exact dependencies.

## Focused GREEN evidence

```text
tests 11
pass 11
fail 0
duration_ms 178.058125
```

The integrity suite confirms catalog and loader equality, valid prerequisite order, existing repository evidence, and the complete ten-section contract for every registered article.

## Full frontend verification

Fresh final commands after all prose and test changes:

```bash
cd frontend
npm test
npm run typecheck
npm run build
```

Results:

```text
npm test: 456 passed, 0 failed
typecheck: passed
vite build: passed, 436 modules transformed
test:build: 6 passed, 0 failed
```

Additional checks:

- Every backticked repository path in the six source indexes exists.
- `git diff --check` passed.
- The prose checker found no hard stop words, banned jargon, em dashes, or inversion patterns. Its only hard report is the two required template labels `一句话解释：` and `本章性质：` in each article.

## Self-review

- Confirmed `agentmaker[anthropic,gemini,rag,search]==0.2.0` is described as an external dependency, not repository-owned framework source.
- Confirmed the chat chapter does not equate streamed text with a durable completed turn and explains replay, cancellation, finalizing, and unknown separately.
- Confirmed the Tool and Skill chapter does not grant Skill files execution authority.
- Confirmed natural-language approval is never presented as a valid proposal decision channel.
- Confirmed `update_application` and timeline-entry edit are described separately from destructive or batch proposal writes.
- Confirmed standard workbook parsing is identified as deterministic while nonstandard text and review extraction may invoke a model.
- Confirmed review outputs remain candidate facts until an atomic user-approved projection.
- Confirmed no platform implementation files or other agents' tutorial phases were changed.

## Concerns

No blocking concerns. The production build retains the repository's existing Vite warning that the initial minified JavaScript chunk exceeds 500 kB; all build gates pass and the six Markdown chapters remain dynamically split into their own chunks.
