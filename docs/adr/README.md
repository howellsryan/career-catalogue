# Architecture Decision Records

The immutable decision log for the site. The living design is [`../design-system.md`](../design-system.md); this directory records why it is shaped that way.

Each decision is one file named `NNN-kebab-title.md`, started from [`000-template.md`](000-template.md). Accepted ADRs are never edited, except to set `Status: Superseded by ADR-NNN`. A changed decision is a new ADR that names the one it replaces.

| ADR | Decision | Status |
| :--- | :--- | :--- |
| [001](001-catalogue-shelf-design.md) | Organise the design around a shelf of subjects | Accepted |
| [002](002-agentic-workflow.md) | Adopt the whitelabel agentic workflow | Superseded by 003 |
| [003](003-shared-agent-kit.md) | Install the agent workflow from Agent-Template | Accepted |
