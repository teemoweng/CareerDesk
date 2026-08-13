# Task 5 Report: Agent product tutorial phase

## Implementation

- Registered phase-3 chapters 16–21 with exact learning dependencies, bilingual summaries, implementation flows, and repository-backed source references.
- Added literal Markdown loaders and six complete Chinese AI product manager chapters for chat transport, AgentMaker assembly, Tool and Skill, guarded actions, application management, and review recording.
- Separated SSE presentation from ledger truth, the model from the assembled Agent, Skill guidance from Tool authority, and read effects from trusted immediate and proposal writes.
- Documented idempotency, request digests, attempt ownership, compare-and-swap, write fence, host-issued authority fields, verified receipts, cooperative cancellation, unknown outcomes, deterministic services, and operation cards.

## Files

- `frontend/src/features/tutorial/tutorialCatalog.ts`
- `frontend/src/features/tutorial/tutorialContent.ts`
- `frontend/src/features/tutorial/tutorialContent.test.mjs`
- `frontend/src/features/tutorial/tutorialContentIntegrity.test.mjs`
- `frontend/src/features/tutorial/tutorialNavigation.test.mjs`
- `frontend/src/features/tutorial/tutorialAgentFacts.test.mjs`
- `frontend/src/features/tutorial/content/16-career-assistant-chat.md`
- `frontend/src/features/tutorial/content/17-agent-assembly.md`
- `frontend/src/features/tutorial/content/18-tools-skills.md`
- `frontend/src/features/tutorial/content/19-safe-agent-actions.md`
- `frontend/src/features/tutorial/content/20-agent-manages-applications.md`
- `frontend/src/features/tutorial/content/21-agent-records-reviews.md`

## Initial RED and GREEN evidence

The loader and phase-3 catalog expectations were added before the production entries and Markdown files. The focused run produced 9 passes and 2 failures for missing chapter loaders and empty phase-3 metadata. After implementation, the focused content and integrity suite passed 11 of 11 tests.

The initial final verification passed 456 of 456 frontend tests, TypeScript typecheck, the Vite production build, and 6 of 6 distribution tests.

## Review fix round 1

Independent review found three factual inaccuracies in chapters 17 and 18. A new narrow test was written first and failed 2 of 2 assertions against the shipped prose.

```text
Agent assembly teaches the aggregate preference instruction budget: FAIL
Tool and Skill teaching follows the resident catalog and runtime authority boundary: FAIL
```

The corrected teaching now states the following source-backed facts.

- The four allowed behavior preference fields share one 1000-character budget across every key and value.
- `build_instructions()` embeds the trusted two-name and description Skill catalog in the resident system prompt. The Agent-visible Skill Tool is `load_skill`; internal discovery audits the bundled catalog and is not an Agent Tool.
- Runtime Tool objects do not declare effect metadata. Host code defines behavior by Tool and action, while the hard-coded `TOOL_ACTION_EFFECTS` test inventory audits registered tools against known direct and proposal executors.

After the prose correction, the same narrow suite passed 2 of 2 tests.

## Final verification

Commands used for the final gate:

```bash
cd frontend
node --test src/features/tutorial/tutorialAgentFacts.test.mjs
node --experimental-strip-types --test \
  src/features/tutorial/tutorialContent.test.mjs \
  src/features/tutorial/tutorialContentIntegrity.test.mjs \
  src/features/tutorial/tutorialNavigation.test.mjs \
  src/features/tutorial/tutorialAgentFacts.test.mjs
npm test
npm run typecheck
npm run build
```

Final review results: Agent facts 2/2, focused tutorial suite 19/19, full frontend suite 458/458, typecheck passed, production build passed, and distribution tests 6/6.

## Self-review

- Confirmed AgentMaker remains described as an external dependency.
- Confirmed Skill bodies load lazily while the lightweight catalog remains resident.
- Confirmed Tool effect classification is described as host and test knowledge rather than runtime metadata.
- Confirmed natural-language approval is never presented as a valid proposal decision channel.
- Confirmed review outputs remain candidate facts until an atomic user-approved projection.

## Concerns

No content blocker. The production build retains the repository's existing Vite warning for an initial minified JavaScript chunk above 500 kB.
