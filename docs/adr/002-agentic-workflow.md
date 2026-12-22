# ADR-002 — Adopt the whitelabel agentic workflow

- Status: Superseded by ADR-003
- Date: 2026-12-22

## Context

The whitelabel repository has a tested way of running agents: gap-first recon, acceptance criteria, sliced builds, and independent CI and browser gates. This repository had one `CLAUDE.md` and no browser checks.

## Decision

Use the same roles, loop and sign-off rules here, for both Claude Code and Antigravity. Replace the pnpm, Workers and insurance rules with this site's own, `pnpm ci:local` with `scripts/ci-local.sh`, and the Playwright suite with `scripts/ui-check.mjs`. Keep GitHub Actions, which this repository already relies on.

Add a sizing rule that whitelabel does not have: posts and small fixes skip the subagents.

## Consequences

- Agents behave the same way in both repositories, and visual changes have a repeatable check.
- The role files exist twice, once per runtime, and must be edited together.
- Improvements made in whitelabel have to be brought over by hand.
