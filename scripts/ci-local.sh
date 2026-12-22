#!/usr/bin/env bash
# The full non-browser gate: unit tests, post lint, build and internal links.
# Mirrors .github/workflows/ci.yml. Needs html-proofer installed standalone:
#   gem install html-proofer -v "~> 5.0"
set -euo pipefail
cd "$(dirname "$0")/.."
export LANG=C.UTF-8 LC_ALL=C.UTF-8 JEKYLL_ENV=production

node --test scripts/*.test.mjs
ruby scripts/lint-posts.rb
bundle exec jekyll build
htmlproofer ./_site --disable-external --allow-hash-href --swap-urls "^/career-catalogue/:/"
echo "ci-local passed."
