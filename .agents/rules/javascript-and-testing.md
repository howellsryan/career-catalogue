---
trigger: glob
globs: assets/js/**,scripts/**,services/**
description: Browser script, test and tooling rules.
---

# JavaScript and Testing Rules

- Plain browser JavaScript, no bundler and no runtime dependencies. Page scripts load with `defer`.
- Practice tools split calculation and validation (`*-core.js`, covered by `scripts/*.test.mjs`) from page behaviour (`*.js`).
- Reader entries stay in the browser. Render them as text, and show a storage failure so the reader can export a backup.
- `node --test scripts/*.test.mjs` needs no packages. Keep it that way.
- `scripts/ui-check.mjs` needs Playwright and `axe-core`. Stub every external request there; never call the live Daily Fact API from a test.
- Add an interaction to `ui-check.mjs` when a page gains behaviour a unit test cannot reach.
- `services/fascinating-fact` is a separate Cloudflare Worker with its own `package.json` and tests. The site build excludes it.
