# Briefing a worker

```text
Goal:      what is true when this is done, and who it is for
Context:   decisions already made, pointers (path:line), what was tried
Yours:     files you own; everything else is read-only
Avoid:     what not to change or decide
Proof:     the command or observation that shows it works
Return:    what to report, and how long
```

Leave a line out when it adds nothing.

## Too thin

> Add rate limiting to the API.

The worker has to guess the limit, the scope and the storage, and you will discover each guess in review.

## Too tight

> Open `limits.ts`, add a Map on line 14, then loop over…

You have done the thinking without seeing the code. If you know every step, make the edit yourself.

## About right

> **Goal:** a client that sends more than 60 requests a minute to `/api/search` gets a 429 with `Retry-After`; other routes are unaffected.
> **Context:** limits belong in middleware, as in `src/middleware/auth.ts:12`. We decided on per-token limits, not per-IP. Counters go in the existing cache binding.
> **Yours:** `src/middleware/rate-limit.ts`, its test, and the one line in `src/router.ts` that registers it.
> **Proof:** a test that sends 61 requests and reads the header.
> **Return:** changed files, the test output, anything you had to assume.

## Common mistakes

- Assuming the worker saw your conversation, your uncommitted changes or another worker's result. It did not. Commit what a worktree needs before you start it.
- Two workers with one file between them.
- Asking a reviewer to confirm the change is good. Ask what is wrong with it.
- Asking for "a full report". Ask for the answer and its evidence.
