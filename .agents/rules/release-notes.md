---
description: Require a player-facing release note after every completed coding task
---

At the end of every completed coding task that changes user- or admin-visible behavior in `bangkok_pool_league`, `bangkok_darts_league`, or `bkkleague_backend` (features, bug fixes, or behavior changes), call the `bkkleague` MCP tool `create_release_note` once before your final reply.

Follow the `release-notes` skill for formatting (`title`, `body`, `kind`, `audiences`). Skip only for pure questions, plans, reviews, or internal refactors with no user-visible effect, and state why if skipped.
