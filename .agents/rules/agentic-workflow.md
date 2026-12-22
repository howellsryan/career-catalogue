---
trigger: always_on
description: Default orchestration standard for every orchestrator and subagent (Claude Code, Antigravity, any other agent runtime): gap-first recon, sliced parallel builds, one test layer per role, and cost-matched models.
---

# Agentic Workflow Standard

This is the default way work is planned, built and verified in this repository. It applies to every orchestrator and subagent. Runtime-specific files (`CLAUDE.md`, `.claude/agents/*`, `.agents/agents/*`) only map these roles onto their own models and tools; they never weaken this standard.

It was brought over from the `whitelabel` repository. The roles, the loop and the sign-off rules are the same; the commands, rules and checks are this site's own.

## 1. When to use the full loop

Match the process to the work. Subagents start cold, so they only pay for themselves on work big enough to split.

| Work | Process |
| :--- | :--- |
| A new or edited post, a typo, a copy change | Orchestrator edits directly, then runs `ruby scripts/lint-posts.rb` and a build |
| A small, contained fix | Orchestrator edits directly, then the gates in step 5 |
| A new page, tool, product type or design change | The full loop |

## 2. Roles and model tiers

| Role | Job | Tier | Claude Code | Antigravity |
| :--- | :--- | :--- | :--- | :--- |
| Orchestrator | Plans, writes AC, slices work, decides `HOLD`s, signs off | Most capable | Opus (main session) | Main agent |
| `scout` | Read-only recon **and gap analysis** | Fast / cheap | `haiku` | `flash` |
| `builder` | Implements one slice against the AC | Capable | `sonnet` | `inherit` |
| `comment-sicko` | Read-only comment and suppression audit | Fast / cheap | `haiku` | `flash` |
| `ci-gate` | Full `scripts/ci-local.sh`, static invariants, AC command checks | Fast / cheap | `haiku` | `flash` |
| `verifier` | Browser, accessibility and visual critique | Capable | `sonnet` | `inherit` |

Antigravity subagent frontmatter only accepts `inherit`, `pro`, `flash` and `flash_lite`; an exact model name makes the agent file silently fail to load.

`ci-gate` and `verifier` are read-only and independent of `builder`. Only the orchestrator issues `APPROVED FOR MERGE`.

## 3. Gap-first recon (`scout`)

Every brief ends with a **Contract Gap Analysis**: for each requirement, whether the existing contracts (`_data` fields, front matter, layouts and includes, CSS tokens, `*-core.js` exports) can express it. Each gap is `requirement → missing capability → smallest generic extension`. The brief also lists stale copy, silent fallthroughs, URL or storage breaks, and conflicting ADRs.

The orchestrator resolves every gap **in the AC before any build starts**, by specifying the extension or narrowing scope. Builders never improvise around a gap.

## 4. Sliced builds

- One `builder` slice is at most about 30 changed files, or one new page or tool.
- **Shared wiring first**: one slice lands cross-cutting changes (tokens, layouts, `_data` fields, navigation). Slices with disjoint files then run as parallel `builder`s, each in its own git worktree, and the orchestrator merges them.
- Each slice gets the same verbatim AC plus one line saying which items it owns.
- Fixes are batched into one round. Small, contained ones are made by the orchestrator, larger ones by `builder`; either way they go through the gates.

## 5. One test layer per role

Each layer runs once per round. Nobody re-runs another role's layer.

| Role | Runs | Never runs |
| :--- | :--- | :--- |
| `builder` | Tests for the JavaScript it changed, the post linter if relevant, a build, and `ui-check.mjs --pages <changed pages>` | Full `ci-local.sh`, the full page set |
| `ci-gate` | `scripts/ci-local.sh`, static invariants, every non-browser AC command | Browser checks |
| `verifier` | `ui-check.mjs` on the page set the AC names, journey walk-throughs, visual critique | `ci-local.sh` |
| Orchestrator | Reads evidence. Its own edits go to the next gate round | Any suite, when using the full loop |

`ci-gate` and `verifier` both build `_site/`, so they must not share a checkout. Commit first, then run `verifier` in its own worktree. A fix round re-runs only the gates whose evidence it invalidates.

### Page set for the verifier

| Touched area | Pages |
| :--- | :--- |
| `assets/css/styles.scss`, `_layouts/default.html`, header, footer, `head.html` | Full set (omit `--pages`) |
| Home page, shelf, `_data/subjects.yml` | `/`, `/tags/`, one post per subject |
| Post layout or prose styles | `/squad-based-agentic-workflow/`, `/fuzzy-search-with-levenshtein/`, `/definition-of-done/` |
| `_data/products.yml`, `products.html` | `/`, `/products/` |
| `practice.scss`, practice header or data | `/practice/` and every tool |
| One practice tool | `/practice/` and that tool |
| Daily Fact | `/daily-fact/` |

## 6. Loop

1. **Recon**: `scout` brief with Contract Gap Analysis.
2. **AC**: the orchestrator writes numbered acceptance criteria (scope, out of scope, files and interfaces, verification commands, browser and visual criteria) and the slice plan, resolving every gap.
3. **Build**: wiring slice, then independent slices in parallel worktrees.
4. **Comment audit**: `comment-sicko` on the merged diff; valid findings go back to be fixed.
5. **Gate**: `ci-gate` and `verifier` in parallel, each with the verbatim AC and the commit.
6. **Sign-off**: the orchestrator compares both tables to the AC. Any `FAIL`, missing evidence, skipped browser check or visual defect loops back to step 3 as one batched round.
7. **Design docs**: after sign-off, if the AC named an ADR or design sections, one docs-only pass writes them up.

## 7. Design docs

`docs/design-system.md` (living) and `docs/adr/` (immutable, numbered) are the source of truth for design and architecture. Accepted ADRs are never edited except to set `Status: Superseded by ADR-NNN`. A docs-only commit re-runs no gates; any other file in the commit voids that.
