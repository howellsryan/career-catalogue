# Project profile

## Commands

- `bundle install`, then `LANG=C.UTF-8 LC_ALL=C.UTF-8 bundle exec jekyll serve --drafts`. Without a UTF-8 locale Sass stops with `Invalid US-ASCII character`.
- The full gate runs `scripts/ci-local.sh`, the same steps as CI. It needs `gem install html-proofer -v "~> 5.0"`, which is kept out of the `Gemfile` on purpose.
- `scripts/new-post.sh "Title"` starts a draft and `scripts/publish.sh _drafts/<file>` publishes it.

## Proof

- **A post:** read it once in the browser as a visitor would.
- **Anything else a reader sees:** follow the [`verify-site`](skills/verify-site/SKILL.md) skill. It runs the browser check in light and dark at desktop and phone width, and says which pages to cover. The gate does not run it.
- **A practice tool:** also enter data, reload to see that it was kept, and export it.

## High-risk areas

- **Old addresses.** `redirect_from` lines and published slugs keep links alive. Never remove one.
- **Saved entries.** The practice tools keep people's work in their browser. A changed storage format must still read the old one.
- **`Gemfile`.** GitHub Pages allows only certain plugins, and a native dependency once broke the Cloudflare build.
- **`assets/css/styles.scss`, layouts, header and footer.** They change every page.

## Where things live

`docs/design-system.md` is the design spec and `docs/adr/` the decisions. `README.md` covers writing posts, and `docs/cloudflare-pages.md` the second host. `services/fascinating-fact` is a separate Worker behind `daily-fact.html`.

## Delivery

Branch, then a pull request against `main`. Merging publishes to GitHub Pages and Cloudflare. Publishing a post in the author's name is the author's decision: leave new writing in `_drafts/` unless asked.

An accepted decision record is never edited, only superseded by a new one.
