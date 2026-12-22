---
name: verify-site
description: >-
  Verifies the site is ready to merge: posts, unit tests, build, links, and
  browser checks in both themes on desktop and phone. Use before opening or
  merging a pull request that changes more than a post.
---

# Verify the Site

Never report a pass without running the command and reading its output.

1. Run `node .agents/kit/gate.mjs full`. It runs `scripts/ci-local.sh`, which also builds `_site/`.
2. Install the browser check's one package if it is missing: `npm install --no-save --no-package-lock axe-core@4`.
3. Run `node scripts/ui-check.mjs --shots <temporary directory>`, with `--pages` from the table when the change is contained.
4. Open every screenshot and judge it against [`docs/design-system.md`](../../../docs/design-system.md): hierarchy, spacing, contrast, clipped text, cropped images, and leaked strings such as `undefined` or raw Liquid.
5. Walk each journey the change touches with real clicks and typing at both sizes, including keyboard only and the empty and error states.
6. If the change touches links or the base URL, also build with `--config _config.yml,_config.cloudflare.yml` and spot-check a page.
7. Read the diff for what no check catches: a removed `redirect_from` line, published slug or old `practice.html` anchor; a hex colour outside the token blocks; a practice tool that sends entries to a service.
8. Report each command, its counts and anything left open.

| Touched area | Pages |
| :--- | :--- |
| `assets/css/styles.scss`, `_layouts/default.html`, header, footer, `head.html` | Full set (omit `--pages`) |
| Home page, shelf, `_data/subjects.yml` | `/`, `/tags/`, one post per subject |
| Post layout or prose styles | `/squad-based-agentic-workflow/`, `/fuzzy-search-with-levenshtein/`, `/definition-of-done/` |
| `_data/products.yml`, `products.html` | `/`, `/products/` |
| `practice.scss`, practice header or data | `/practice/` and every tool |
| One practice tool | `/practice/` and that tool |
| Daily Fact | `/daily-fact/` |
