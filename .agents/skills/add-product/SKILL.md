---
name: add-product
description: >-
  Adds a product to the Products page and the home page strip, or updates or
  removes one. Use when a new product goes live or its details change.
---

# Add a Product

`_data/products.yml` is the only list. The Products page, home strip and footer all read it.

1. **Check it is live.** Open the URL and confirm it loads for the public. Do not list private, staging or preview sites.
2. **Capture the screenshot** from the live product at a 16:10 viewport and save it as `assets/img/products/<id>.webp` at 1280x800, ideally under 80 KB. Choose a view that shows what the product does.
3. **Add the entry** in display order. `ground` and `ink` come from the product's own branding and need a contrast ratio of at least 4.5:1. Every entry in `facts` must be checkable on the product's own site.
4. **List related posts** under `posts` by URL if any exist. They appear under "How <name> is made".
5. **Check it**: `bundle exec jekyll build`, then `node scripts/ui-check.mjs --pages /,/products/ --shots <directory>`, and look at the screenshots. The first product gets the full-width plate, and an even number after it keeps the grid full.
