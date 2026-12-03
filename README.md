<img width="2494" height="1546" alt="image" src="https://github.com/user-attachments/assets/0fbe28fd-c11c-4b8f-9a17-14dc8aa5154a" />

<img width="2494" height="1546" alt="image" src="https://github.com/user-attachments/assets/31fa4598-a187-49e5-bd54-fd52105fb58c" />


CaptureQuest is an MMO based on the original Pokémon GameBoy games from 1996. It uses data extracted directly from the original game cartridges and source-derived project data to rebuild Kanto as a multiplayer world, with a Go server managing durable gameplay state and a Phaser/TypeScript client rendering responsive moment-to-moment movement. The project aims to preserve the shape of the Red/Blue adventure while adding MMO-style persistence, chat, shared spaces, scripted events, expanded world systems, and eventually player-driven features like land ownership and dynamic map growth.

<h2 align="center">
  <a href="https://capturequest.net/">Play it now!</a>
</h2>

## Fresh Local Bootstrap

CaptureQuest's raw Pokémon data comes from the bundled extractor submodule,
[`pokemon-gameboy-extractor-tool`](https://github.com/brynnb/pokemon-gameboy-extractor-tool).
That public tool turns the cartridge/source data into generated maps, tiles,
sprites, script candidates, and a SQLite artifact named `pokemon.db`.
CaptureQuest imports those generated outputs into its runtime asset folders and
Postgres database instead of depending on private local database state or
committed generated assets.

For a clean checkout, clone with submodules and run the CaptureQuest bootstrap:

```bash
git clone --recurse-submodules https://github.com/brynnb/capture-quest.git
cd capture-quest
npm run bootstrap:fresh
npm run dev:all
```

If you cloned without submodules, run:

```bash
git submodule update --init --recursive
```

`npm run bootstrap:fresh` initializes the extractor submodule, runs the
extractor pipeline, syncs generated assets into `public/`, imports generated
script JSON, applies the flattened Postgres schema, imports the SQLite data,
runs database smoke checks, generates audio manifests, and refreshes generated
TypeScript API bindings. It defaults to `--create --reset`; pass bootstrap
script args after `--` if you need a different database mode.

The asset sync fetches 96x96 Pokémon battle sprites from PokeAPI during
bootstrap when network access is available, falling back to extractor-rendered
sprites if needed.

To regenerate only files and assets without touching Postgres:

```bash
npm run bootstrap:assets
```

The bootstrap validates the extractor artifact before copying it. The SQLite
file must contain both usable tile data and generated script-event tables; if
`tiles` or `tile_images` are empty, install RGBDS so the extractor can run
`rgbgfx`, then rerun `npm run bootstrap:assets`.

If you want to use an external extractor checkout instead of the submodule, set
`POKEMON_EXTRACTOR_ROOT=/path/to/pokemon-gameboy-extractor-tool` or
`POKEMON_DB_SOURCE=/path/to/pokemon.db`.

## Operations and deployment

Production deployment is data-bearing: it publishes a validated generated asset
family, backs up Postgres, refreshes extracted static data while preserving
runtime/player state and current tile edits, restarts the server, and verifies
the live artifact contract. Read [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) before
every deployment. Import/schema details are in
[`docs/DATABASE_BOOTSTRAP.md`](docs/DATABASE_BOOTSTRAP.md), and repository-wide
agent constraints are in [`AGENTS.md`](AGENTS.md).

## Server architecture and status

The server-authoritative refactor (`codex/server-foundations`) has been merged
into `main` and closed as a baseline. See
[`docs/SERVER_FOUNDATIONS.md`](docs/SERVER_FOUNDATIONS.md) for the current
baseline summary, [`docs/SERVER_COMMAND_AUDIT.md`](docs/SERVER_COMMAND_AUDIT.md)
for the two-tier command policy and remaining high-leverage cleanup list, and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the ownership, transaction,
and protocol design.

## Browser Smoke Tests

CaptureQuest has a small Playwright smoke-test harness for browser-level checks.
Start the app in one terminal:

```bash
npm run dev:test
```

Then run Playwright in Docker from another terminal:

```bash
npm run test:e2e:docker
```

Use `E2E_APP_URL=http://localhost:5174 npm run test:e2e:docker` if Vite picked
a different port.
