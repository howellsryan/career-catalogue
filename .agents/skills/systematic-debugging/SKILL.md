---
name: systematic-debugging
description: Use when something fails and the cause is unknown, such as a failing or flaky test, wrong output, a crash or a fix that did not hold. Not for new features or known causes.
---

# Systematic debugging

Find the cause before changing the code. A change that hides the symptom leaves the bug and adds another.

## 1. See it fail

Read the whole error. Reproduce it with the smallest command you can, and keep that command: it becomes the proof. If it will not reproduce, collect evidence (inputs, versions, timing, logs) until it does.

## 2. Find where it goes wrong

Check what changed recently. Then follow the bad value back to the first place it is wrong. In a system with layers, print what crosses each boundary once, and let that one run show you which side is at fault.

Compare with something similar that works, and list every difference, including the ones that "cannot matter".

## 3. Test one explanation

Write it as a sentence: *X causes this, because Y; if so, Z will happen when I do W.* Do W. If Z does not happen, drop the explanation and undo the change. Change one thing at a time.

## 4. Fix the cause

Turn the reproduction into a test and see it fail. Fix it where the value first goes wrong, not where it was noticed. See the test pass, then look for the same mistake elsewhere.

## When fixes fail

Two failed fixes: stop and write down the assumption they share, then test that assumption directly.
Three: do not try a fourth. Either the design is wrong or something you believe is false. Say so, with the evidence.

## Flaky runs

"Flaky" describes a symptom. Look for shared state, ordering, time, randomness and real network calls. Rerun once, and only if the failure points at infrastructure the change does not touch. Never skip the test.
