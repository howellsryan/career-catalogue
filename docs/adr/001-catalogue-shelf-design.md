# ADR-001 — Organise the design around a shelf of subjects

- Status: Accepted
- Date: 2026-12-22

## Context

The site held 38 posts, nine practice tools and a daily fact, but the home page was one long list and every page looked alike. Readers could not see what the writing covered, and there was nowhere to show the products built alongside it.

## Decision

Each post is a book on a shelf. Five subjects each have one colour, and a post's first tag decides its subject. That colour appears on the home page spine, the index, the post cover and the Topics page. Spine height follows reading time and the number is the post's place in the catalogue.

Products are listed in one data file and shown on their own page, using each product's own colours.

The site stays a static Jekyll build with no bundler or runtime dependencies, so GitHub Pages and Cloudflare Pages both keep working.

## Consequences

- Subject, search and sort drive the shelf and the index together, and readers can see the balance of topics at a glance.
- Tag order now matters, and every new tag must be given a subject. The linter enforces the second part.
- Catalogue numbers come from publication order, so publishing a back-dated post renumbers later ones. Numbers must not be used in URLs.
- The shelf grows sideways, so it scrolls on every screen size.
