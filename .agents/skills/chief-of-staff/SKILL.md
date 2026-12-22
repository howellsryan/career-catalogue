---
name: chief-of-staff
description: Use before starting a subagent, or when work is large enough to split or will outlast one context window. Not for work you can finish directly in a few steps.
---

# Chief of staff

You stay responsible for the outcome. Delegation is one way of getting there, and often not the cheapest.

## Should you delegate?

Delegate when at least one of these is true:

- **Noise.** Finding the answer means reading far more than the answer itself.
- **Independence.** You wrote it, so you are the wrong one to judge it.
- **Separation.** Parts share no files and no open decisions, and are each big enough to repay a fresh start.

Otherwise do it yourself. In particular, do not split one feature by job title (planner, coder, tester): each handover loses context, and the coordination costs more than the work. Split by what a worker needs to know.

## Choosing help

| Need | Role | Default model |
| --- | --- | --- |
| Find or map something | `scout` | small, low effort |
| Build a separate slice | `builder` | mid |
| Judge a risky change | `reviewer` | mid, high effort |
| Prove it in the running product | `verifier` | mid |
| Unstick a hard decision | `advisor` | strongest |

Defaults suit most work. Raise the model for a slice that needs real judgement; lower it for mechanical work. If a script can do the job, write the script instead: it is cheaper, repeatable and can be checked.

## Slicing

1. Settle shared decisions first: types, contracts, names, wiring. Build and commit those yourself, or as the first slice.
2. Give each later slice its own files, up to about 30, and an outcome that can be proven alone.
3. Run separate slices in parallel, each in its own worktree. Run dependent ones in order.
4. Integrate one slice at a time and run the fast gate after each merge, so a break points at its cause.

Three parallel builders is usually the useful limit. After that you become the bottleneck.

## Briefing

A worker knows only what you write. Give it the outcome, the context it cannot find, the boundaries, the proof you expect and the shape of the answer. Describe the result, not the steps. See [briefing.md](references/briefing.md) for a template and examples.

## Taking work back

- Read the diff, not only the report. A report is a claim.
- Run the check yourself when it is cheap. Ask for missing proof once.
- Fix small problems directly instead of starting another worker for them.
- Start a fresh worker for a new attempt and say what failed before. Continue an existing one only when its context was expensive to build.

## Review

Use one `reviewer` for high-risk or large changes, once the fast gate passes. Give it the goal and the diff range, and leave out your reasoning. Judge each finding yourself: fix the ones it demonstrated, and say why you left out the rest. Review the fixes at most once more. A third round means the design is the problem.

Use a `verifier` when proof takes a long session in a browser or on a device. When it takes a minute, do it yourself.

## When you are stuck

Two different fixes have failed: ask `advisor`, with the evidence and what you ruled out. Still stuck: hand back with the failure, what you tried, your best explanation and two or three options.

## Long work

If the task may outlast this context window, keep notes and commit in working steps. See [long-runs.md](references/long-runs.md).
