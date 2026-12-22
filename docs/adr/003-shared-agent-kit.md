# ADR-003 — Install the agent workflow from Agent-Template

- Status: Accepted
- Date: 2026-12-22

## Context

ADR-002 copied the whitelabel workflow here by hand. Every role existed twice, improvements had to be carried over by hand, and larger work always went through the same fixed sequence of agents.

## Decision

Install the shared workflow from the Agent-Template repository with its agent kit. It replaces ADR-002.

The main agent chooses how to do the work and may do it alone. What stays fixed is the evidence: a gate that runs `scripts/ci-local.sh`, limits on retries, and no loosened checks. This site keeps its own rules, `add-product`, `verify-site`, and the browser check in `scripts/ui-check.mjs`.

## Consequences

- Every repository works the same way, and an improvement is made once.
- The installed files are generated. They are changed in Agent-Template and updated with `node .agents/kit/kit.mjs update`.
- The browser check still has to be run by whoever makes a visual change. The gate does not run it.
