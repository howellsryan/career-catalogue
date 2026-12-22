---
name: verification-before-completion
description: Use before saying work is done, fixed or passing, and before a commit, pull request or handover. Not needed when nothing changed.
---

# Verification before completion

Decide what would prove the claim, do that on the current version, read the result, and then make the claim.

| Claim | Proof |
| --- | --- |
| The checks pass | `gate.mjs full` on this version |
| The bug is fixed | The reproduction failed before the change and passes after it |
| The feature works | You used it as a user would and saw the result |
| It looks right | You opened the screenshot, at every size the project supports |
| It is faster or cheaper | The same measurement before and after |
| The migration is safe | It ran against realistic existing data, twice |
| Nothing else broke | You tried the neighbouring features that share the code |
| A subagent finished it | You read the diff and saw the evidence |

The project's own proofs are in `.agents/project.md` and take priority over this table.

## What does not count

- A run from before your latest edit.
- Reasoning that the code looks correct.
- A test you never saw fail.
- A screenshot nobody looked at.
- Output that was cut off before the result.

## Keep it proportionate

Match the proof to the risk. A wording change needs one look; a payment change needs the full path, including the failure. Run each check once per version and reuse the result.

## Say both halves

Report what you proved and how, then what you did not, and why. "I could not test the upload on a real phone" is useful. Leaving it out is not.
