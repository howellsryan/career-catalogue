---
trigger: glob
globs: _posts/**,_drafts/**,*.md
description: Rules for posts, page copy, URLs and metadata.
---

# Content and SEO Rules

- Posts are the author's own voice. Do not rewrite published posts unless asked.
- Post front matter: `layout`, `title`, `date` (matching the filename), `description`, `tags`. No `# H1` in the body.
- The **first tag** decides the shelf, the cover colour and the subject filter, so put the main subject first. Every allowed tag belongs to one subject in `_data/subjects.yml`; the linter checks this.
- The home page and spine show the part of a title before `": "`, so keep that part meaningful on its own.
- Never remove `redirect_from` lines or change a published slug.
- Copy is British English, plain and specific. State only facts that can be checked, such as a figure shown on the product's own site.
