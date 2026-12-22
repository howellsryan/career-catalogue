---
name: no-comments
description: >-
  Scrubs comment clutter and unsafe suppressions from a scoped diff by running
  the read-only comment-sicko agent, auditing its report and applying the
  accepted findings. Use before finalising a pull request.
---

# No-Comments Scrub

1. **Scope**: use the caller's scope, or the branch diff against `main` plus uncommitted and untracked source files.
2. **Review**: run [`comment-sicko`](../../agents/comment-sicko.md) with only that scope. Do not restate its rules.
3. **Audit**: read each flagged `path:line` in context. Reject findings that meet the keep list, and leave `HOLD` items alone unless you verify them.
4. **Apply**: delete accepted comments, fix trivial `MUST KILL` items at their cause, and list the rest as open. Where a deleted note held a real invariant, cover it with a test or lint rule.
5. **Verify and report**: run `scripts/ci-local.sh`, then report counts, `HOLD` items with where to check them, and anything rejected or left open.
