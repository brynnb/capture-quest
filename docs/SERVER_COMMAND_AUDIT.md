# Server Command Policy & Remaining Cleanup

**Status: 90-opcode audit closed (2026-12-02).**
The broad `server-foundations` hardening pass achieved its core goals (see
[`SERVER_FOUNDATIONS.md`](SERVER_FOUNDATIONS.md) and the archived log in
[`archive/SERVER_FOUNDATIONS_LOG.md`](archive/SERVER_FOUNDATIONS_LOG.md)). Going
forward, apply engineering rigor proportionally rather than running every opcode
through the same fault-injection checklist.

## Two-Tier Command Policy

| Tier | Scope | Required Standard |
| --- | --- | --- |
| **Tier 1 — High-value / anti-dupe** | Accounts, character create/delete, catching, party & PC storage, inventory, shops, trades, battle rewards | Injected cancellable Postgres transaction, server-side ownership/eligibility check, replay safety, and focused Go/Postgres tests. (Already implemented across these families.) |
| **Tier 2 — Low-stakes / recoverable** | Field moves (`CUT`, `FLASH`, `STRENGTH`, `SURF`, `FLY`, `DIG`, `TELEPORT`), elevators, Warp Home, options, dialogue/informational reads, ordinary steps | Server-side validation, clean mutation or read, and normal reconnect state reload. Do **not** add new durable receipt tables, revision counters, or SIGKILL crash-recovery E2E specs for Tier 2 actions. |

## Recommended Next Work (Prioritized)

Completed on 2026-12-02:
- **Retired `StructToMap` and `ItemToMap` completely** from the Go server:
  migrated `PhaserWildEncountersRequest`, `PhaserTrainerDataRequest`,
  `PhaserHiddenObjectsRequest`, `TilePropertiesResponse`, `broadcastTileChanges`,
  and `PhaserActorPositionUpdate` broadcasts to direct typed JSON serialization
  (and moved the three data handlers off `GlobalWorldDB` onto injected
  `wh.database` with bounded command contexts).
- **Hardened `/register` loopback check** to reuse `isDirectLoopbackRequest`
  (rejecting reverse-proxied requests with forwarding headers).

Remaining high-leverage items before focusing fully on gameplay features:

1. **Deploy the Nov 13 movement & loading commits (`8855925`..`074ca49`)**
   - `main` is ahead of the verified `ea4d456` production release.
   - Run the `code` deployment lane per [`DEPLOYMENT.md`](DEPLOYMENT.md) and
     verify live movement feel and world loading.
2. **Shift Playwright E2E effort to gameplay features**
   - Stop adding speculative fault-injection/SIGKILL recovery specs unless
     reproducing a real bug or modifying a Tier 1 transaction boundary.
   - When adding new browser tests, prioritize actual player flows (e.g., Oak's
     intro/lab starter flow, bike/surf transitions, and new MMO features).
3. **(Optional) Retire `scripts/fix-tygo-casing.sh`**
   - `StructToMap` is gone, so runtime serialization no longer uses reflection.
     `fix-tygo-casing.sh` only remains because `tygo` exports ~30 internal Go
     structs in `internal/world` into `world_api.ts`; clean up only if you want
     to narrow `tygo.yaml` to wire DTOs.

## Explicitly Deferred (Do Not Reopen Without a Real Bug)

- Per-opcode theoretical edge cases ("native loss-at-commit", held-reply
  retirement across same-character reentry, sustained revision churn) on Tier 2
  commands.
- Exact `CUT` block-swap provenance or simulator text-golden rewrites.
- Full background-worker/cache formal audit unless a concrete concurrency bug
  appears in testing or production.
