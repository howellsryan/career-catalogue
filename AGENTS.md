# AGENTS.md

Always-on guidance for every AI assistant working in this repository.

## What this is

A Jekyll blog ("Career Catalogue") deployed to GitHub Pages at
`https://howellsryan.github.io/career-catalogue/` (note the `/career-catalogue`
baseurl — every internal link must go through `relative_url` / `absolute_url`).
It is also deployed to Cloudflare Pages at the domain root; see `docs/cloudflare-pages.md`.

## Conventions that matter

- **Posts** live in `_posts/` as `YYYY-MM-DD-slug.md`. Front matter must include
  `layout: post`, `title`, `date` (matching the filename), `description`, and
  `tags`. The body must **not** start with an `# H1` — the layout renders the
  title. `scripts/lint-posts.rb` enforces all of this.
- **Tags** come from a fixed taxonomy defined in `scripts/lint-posts.rb`
  (`ALLOWED_TAGS`). Reuse existing tags; only add a new one there when necessary,
  and give it a subject in `_data/subjects.yml`. A post's **first** tag decides its
  subject, which sets its colour on the shelf, cover and filters.
- **Products** (`products.html`, permalink `/products/`) come from
  `_data/products.yml`, which also feeds the home page strip and the footer.
  List only products that are publicly live. See `.agents/skills/add-product`.
- **Navigation** comes from `_data/navigation.yml`.
- **Drafts** go in `_drafts/` (never published). Use `scripts/new-post.sh` to
  create one and `scripts/publish.sh` to promote it into `_posts/`.
- **Old URLs** are preserved with `redirect_from` — don't remove those lines.
- **Practice** (`practice.html`, permalink `/practice/`) is the tools catalogue.
  `_data/practice.yml` owns the tool names, routes, job groups and introductions;
  `_includes/practice-header.html` shares breadcrumbs and the tool switcher across
  all nine pages. Original tools (`retro.html`, `forecast.html`, `health.html`,
  `one-to-ones.html`, `room.html`) include `_includes/practice-panels/*`.
  `practice.js` initializes only the mounted tool; calculations and validation
  live in `practice-core.js`. `practice-catalogue.js` preserves old tab bookmarks.
  Keep `assets/css/practice.scss` on existing site tokens. Run
  `node --test scripts/*.test.mjs` when changing these tools.
- **Companion tools** (`work-brief.html`, `fuzzy-search.html`, `experiment.html`,
  `demo.html`) live under `/practice/` and use the same CSS tokens. Their
  `assets/js/*-core.js` modules hold pure validation/calculations and their
  matching `assets/js/*.js` modules manage the page. `practice-kit.js` provides
  browser-local persistence and export helpers. Keep user entries local, render
  previews as text, and show storage failures so readers can export a backup.

## Design system

- `docs/design-system.md` is the spec. All site styling is in
  `assets/css/styles.scss` (Sass, compiled by Jekyll); tools add `practice.scss`.
- Colours, spacing and type are CSS custom properties on `:root`. If you add a
  colour that changes with the theme, define it in `:root` **and** in the
  `dark-theme` mixin, which feeds both the system preference and the toggle.
- Fonts: Archivo (headings and UI, using its width axis) + Literata (long reading),
  loaded from Google Fonts with system fallbacks.

## Building & verifying

```bash
scripts/ci-local.sh          # unit tests, post lint, build, internal links
node scripts/ui-check.mjs    # browser check of _site; see the file header for setup
```

`ci-local.sh` needs `html-proofer` installed standalone (`gem install html-proofer -v "~> 5.0"`).
The `--swap-urls` flag is required because links are `baseurl`-prefixed but
`_site` isn't nested under `career-catalogue/`.

## Gotchas

- GitHub Pages pins gem versions via the `github-pages` gem; only use plugins on
  its allow-list. `html-proofer` is intentionally NOT in the Gemfile (its native
  deps broke the Cloudflare build); CI installs it standalone.
- On some local shells Ruby's Sass throws `Invalid US-ASCII character` — that's a
  locale issue, fixed by exporting a UTF-8 locale, not a code bug.
- A stray `_site/assets/css/style.css` may appear from the Pages default theme;
  it's unused and gitignored via `_site/`.
- GitHub Pages uses Ruby Sass 3.7, which evaluates `min()` and `max()` itself. Write
  mixed-unit ones as `#{"min(...)"}`.

## Agentic workflow

[`.agents/rules/agentic-workflow.md`](.agents/rules/agentic-workflow.md) is the default standard for every orchestrator and subagent. In short:

- Posts and small fixes are edited directly. New pages, tools and design changes use the full loop.
- `scout` briefs end with a Contract Gap Analysis, and the orchestrator resolves each gap in the acceptance criteria before any build.
- `builder` slices run in parallel worktrees after one shared-wiring slice.
- `ci-gate` runs `scripts/ci-local.sh`; `verifier` runs `scripts/ui-check.mjs` and the visual critique. Neither edits code.
- Only the orchestrator signs off.

Role files live in `.claude/agents/` (Claude Code) and `.agents/agents/` (Antigravity). Edit both together.
Scoped rules are in `.agents/rules/`, skills in `.agents/skills/`, decisions in `docs/adr/`.
