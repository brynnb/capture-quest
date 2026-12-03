# Server Foundations Summary

**Status: Closed as a baseline (2026-12-02).**
Merged to `main` via PR #1 (`2753f75`), verified in production at `ea4d456`
([run 43496720309](https://github.com/brynnb/capture-quest/actions/runs/43496720309)),
and followed by loading coverage and local movement prediction (`8855925`..`074ca49`).

The full 2026-09-25 to 2026-11-13 checkpoint log is archived at
[`docs/archive/SERVER_FOUNDATIONS_LOG.md`](archive/SERVER_FOUNDATIONS_LOG.md).
Do not append new running logs there.

## What Is Built and Verified

- **Authoritative movement with local prediction (`074ca49`, `579dbb5`, `8855925`)**:
  Opcode 45 (client coordinate setter) is retired. Walking predicts locally via
  `OptimisticMovementPipeline` and commits sequentially on the server with
  collision checks, pacing, effects, and stream fencing. World entry and map
  transitions stay behind an owned loading screen with explicit Retry.
- **Transactional Tier 1 state**: Character creation/deletion, world entry
  restoration, PC box storage, party reorder, shops, trades, Repel, item
  pickups, battle rewards/learning, Safari visits, and Game Corner slots/prizes
  use injected cancellable Postgres transactions, server-side ownership checks,
  and replay protection.
- **Typed contracts & injected DBs**: Most world/content endpoints use explicit
  JSON tags and generated Tygo bindings (`npm run tygo`) instead of global DB
  singletons and reflection.
- **Production release pipeline (`ea4d456`)**: Coordinated schema/backend/frontend
  deployment with v4 script-asset caching, `/api/ready`, and verified predeploy
  backups on Lightsail.

## Direction Going Forward

See [`docs/SERVER_COMMAND_AUDIT.md`](SERVER_COMMAND_AUDIT.md) for the two-tier
engineering bar and the short list of high-leverage cleanup items worth finishing
before shifting focus back to gameplay features.

## Reproducible PostgreSQL Tests

With `initdb`, `pg_ctl`, and Go available:

```bash
bash scripts/testing/run-go-postgres.sh
```

The runner starts a private Postgres cluster under `/var/tmp`, runs race-enabled
Go tests against isolated schemas, and stops only that cluster.
