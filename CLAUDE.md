@AGENTS.md

# Claude Code: Opus Orchestration Workflow

The project guidance above (imported from `AGENTS.md`) applies to every session and subagent. The orchestration standard is [`.agents/rules/agentic-workflow.md`](.agents/rules/agentic-workflow.md). This file only maps it onto Claude Code.

## Roles

**Opus (main session)** is the orchestrator and final authority. It plans, resolves contract gaps, writes the acceptance criteria and slice plan, reviews evidence and signs off. It delegates when work splits into pieces large enough to repay a subagent's start-up reading, and makes posts, copy changes and small fixes directly.

| Subagent | Model | Owns |
| :--- | :--- | :--- |
| `scout` | `haiku` | Read-only recon brief and Contract Gap Analysis |
| `builder` | `sonnet` | One build slice and its own test layer |
| `comment-sicko` | `haiku` | Read-only comment and suppression audit |
| `ci-gate` | `haiku` | `scripts/ci-local.sh`, static invariants, non-browser AC checks |
| `verifier` | `sonnet` | `scripts/ui-check.mjs`, journey walk-throughs, visual critique |

## Full loop

1. **Recon.** Ask `scout` for a compact brief: paths, data fields, tokens, line ranges, and the Contract Gap Analysis.
2. **Acceptance criteria and slices.** Resolve every gap, then write a numbered, testable contract: scope, out of scope, files and interfaces, verification commands (always including `scripts/ci-local.sh`), the `ui-check.mjs` page set, journeys to walk, visual criteria from `docs/design-system.md`, and whether an ADR is needed. Every subagent receives this block verbatim plus the items it owns.
3. **Build.** Land the shared-wiring slice and commit it, then launch independent slices as parallel `builder`s with `isolation: "worktree"` and merge them. `.claude/settings.json` sets `worktree.baseRef` to `head`, so worktrees start from the current commit; uncommitted changes are not carried over.
4. **Comment audit.** Run `comment-sicko` on the merged diff. Opus decides `HOLD` items.
5. **Gate.** Commit, then launch `ci-gate` in the main checkout and `verifier` with `isolation: "worktree"` together, each with the AC and the commit SHA.
6. **Sign-off.** Compare both tables to the AC. Batch fixes into one round and re-run only the gates it invalidates. Do not issue `APPROVED FOR MERGE` if browser checks were skipped or blocked for UI work, or if a visual defect remains.
7. **Design docs.** If the AC named an ADR or design sections, one `builder` pass limited to `docs/adr/**` and `docs/design-system.md` writes them up in a separate commit.
