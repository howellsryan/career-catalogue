---
name: plan-gate
description: Use before the first edit when a change touches a high-risk area in .agents/project.md, stored data, auth, a public contract or deployment, or is new to this codebase. Not for routine work.
---

# Plan gate

Write the plan before the first edit, from what the code says rather than from memory.

```text
Goal:          the observable result
Proof:         the command, test or observation for each part of the goal
Gaps:          what today's types, contracts or data cannot express, and how each is resolved
Unknowns:      each with the quickest way to settle it
Steps:         ordered, each leaving the repository working
Undo:          how to back out once this is live
Out of bounds: what this will not change
```

- **Settle the gaps first.** Compare the request with the current contracts and find what they cannot represent, plus every list, copy or document the change would make wrong. A gap found now is a decision; found later it is a rewrite.
- **Test the riskiest unknown before planning around it.** A ten-minute experiment beats a page of reasoning.
- **Cut the plan when it passes seven steps.** Deliver a smaller piece that works, then plan the next.
- **Stored data moves in stages:** add the new shape, write both, move the old data, then remove the old shape. Never edit a migration that has already run.
- **When reality contradicts the plan, stop and change the plan.** Do not bend the code to fit it.

Show the plan and wait only when it contains a decision that belongs to the user: what the product does, cost, or something that cannot be undone. Otherwise state it briefly and start.
