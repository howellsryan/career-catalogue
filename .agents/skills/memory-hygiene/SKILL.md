---
name: memory-hygiene
description: Use when changing standing guidance for agents (AGENTS.md, .agents/ rules, skills) or when a user correction should outlive the session. Not for code or working notes.
---

# Memory hygiene

Every standing instruction is paid for in every session that loads it, and a wrong one is worse than none.

## Does it earn a place?

Keep it only if a capable agent would get it wrong without being told, and the code, tests and history do not already show it. Usually that means a decision and its reason, a correction from the user, a constraint from outside, or a trap that already caught someone.

Leave out directory listings, restated defaults, general advice and anything a check already enforces.

## Where does it go?

| It matters… | Put it in |
| --- | --- |
| always, and a tool can enforce it | a lint rule, type, test or hook |
| always, and only words can say it | `AGENTS.md`, outside the kit block |
| before changing this repository | `.agents/project.md` |
| in some directories | `.agents/rules/<topic>.md` |
| for one kind of task | a skill |
| as background | `docs/`, linked from one of the above |
| in every repository | the agent kit template |

## Writing it

State the rule, then the reason in the same sentence. Remove something stale in the same change. Keep one home for each fact and link to it.

A skill's description decides whether it is ever read. Say when it applies and when it does not, in the words of the situation. Do not summarise the contents: a reader who thinks they know the answer will not open it.

## Reading it

Guidance describes the past. Decisions age slowly; paths, versions and "currently" age quickly. Check the ones you are about to rely on. When guidance and reality disagree, trust reality and correct the guidance in the same change.
