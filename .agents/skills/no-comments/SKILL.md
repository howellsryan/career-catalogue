---
name: no-comments
description: Use when writing or removing code comments, when the gate lists added comments, or when a suppression seems necessary. Not for Markdown or published API docs.
---

# No comments

Code says what happens. Names, types and tests say what is intended. A comment is for the one thing none of them can say.

**Keep** a comment only when it states a fact from outside the code that a careful reader would otherwise get wrong: a platform bug, a protocol or legal requirement, a unit or limit set by someone else, a surprising ordering rule. Name the source. One or two lines.

**Remove** narration, section banners, commented-out code, changelog notes, ticket numbers, apologies, and explanations of a workaround you could remove instead.

**Convert** a comment that protects a rule ("keep in sync", "must run first", "never negative") into something that enforces it: a type, a test, an assertion or a lint rule. Then delete the comment.

**Never add** a suppression such as `eslint-disable`, `@ts-ignore` or `noqa` to get past a check. Fix the cause. If the tool is wrong, correct its configuration for everyone. When an exception is unavoidable, add it to `guard.allow` in `.agents/kit.json` with the reason, where a person will see it in review.

Stricter project rules win: some repositories allow no comments at all in certain files.
