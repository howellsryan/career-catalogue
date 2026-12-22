---
name: verify-site
description: >-
  Verifies the site is ready to merge: posts, unit tests, build, links, and
  browser checks in both themes on desktop and phone. Use before opening or
  merging a pull request that changes more than a post.
---

# Verify the Site

Never report a pass without running the command and reading its output.

1. Run [`no-comments`](../no-comments/SKILL.md) on the diff.
2. Run `scripts/ci-local.sh`.
3. Run `node scripts/ui-check.mjs --shots <temporary directory>`, limited to the page set in [`agentic-workflow.md`](../../rules/agentic-workflow.md) section 5 when the change is contained.
4. Open the screenshots and judge them against [`docs/design-system.md`](../../../docs/design-system.md).
5. If the change touches links or the base URL, also build with `--config _config.yml,_config.cloudflare.yml` and spot-check a page.
6. Report a Pass/Fail list with each command, its counts and anything left open.
