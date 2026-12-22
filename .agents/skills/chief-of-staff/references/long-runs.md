# Work that outlasts one context window

Conversation history is compacted; files and commits are not. Keep the state there.

## Notes

Save notes when you settle the plan, finish a slice, or learn something you would hate to rediscover:

```bash
node .agents/kit/kit.mjs note <<'NOTES'
Goal: …
Decided: … because …
Done: … (commit)
Next: …
Watch out: …
NOTES
```

Each save replaces the last, so write the whole picture in under a page. The kit stores it outside the working tree and shows it again after compaction or a resume, where hooks run. Elsewhere, read `.git/agent-kit/notes.md`.

## Rhythm

- Finish and commit one provable piece before starting the next. A half-built piece at compaction time costs the most to recover.
- Keep the list of remaining pieces in the notes, each with its proof. Do not drop a piece or soften its proof to make the list shorter.
- Start the next session by running the fast gate, so you know whether you inherited a working state.
- Do not poll. Start background work, do something else, and wait for the notification.
