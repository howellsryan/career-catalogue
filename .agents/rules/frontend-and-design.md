---
trigger: glob
globs: _layouts/**,_includes/**,_data/**,assets/css/**,*.html
description: Layout, styling and data-file rules for the site.
---

# Frontend and Design Rules

- `docs/design-system.md` is the design spec. Read it before changing how anything looks.
- Use the tokens in `assets/css/styles.scss`. A new colour goes in `:root` **and** the `dark-theme` mixin. Subject colours are the same in both themes.
- Subject colour comes from `data-subject` on an ancestor and is read as `--cloth` and `--cloth-ink`. Never set text in a subject colour; use it as a ground or a marker.
- `practice.scss` uses the site tokens and defines no colours.
- GitHub Pages compiles with Ruby Sass 3.7. Write mixed-unit `min()` and `max()` as `#{"min(...)"}`, and use `rgba(r, g, b, a)`.
- Content that repeats lives in `_data/`: `navigation.yml`, `subjects.yml`, `products.yml`, `practice.yml`. Do not repeat those lists in templates or copy.
- Pages must work at 390px with no sideways scrolling, with tap targets around 44px, and be readable without JavaScript.
- Every link and asset goes through `relative_url` or `absolute_url`, because GitHub Pages serves the site under `/career-catalogue`.
- Motion respects `prefers-reduced-motion`.
