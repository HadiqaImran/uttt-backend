# Ultimate Tic Tac Toe — Backend (Group 8)

The UTTT Engine: the game rules, the computer opponent (Easy, Medium, Hard), game analysis, a REST API and a small SQLite database of shared replays. The frontend is built by Group 4 in its own repository.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
cp .env.example .env     # optional, the defaults work locally
npm run dev              # API on http://localhost:8787/api/v1, restarts on changes
```

Check it works: open http://localhost:8787/api/v1/health

## Check it

```bash
npm run typecheck        # TypeScript errors
npm test                 # engine and API tests (about 25 seconds)
npm run trace            # rebuilds docs/traceability.md
npm run tournament       # AI levels against each other (slow)
npm start & npm run loadtest    # 10 Hard games at once
npm run scorecard        # rebuilds docs/evidence/scorecard.md
```

## What is where

| Folder | What it is |
|---|---|
| `packages/engine` | Rules, AI and analysis. Pure TypeScript, no dependencies. Also used by the frontend for offline play. |
| `apps/server` | Fastify REST API, session manager, replay store, AI worker threads |
| `docs/openapi.yaml` | The API contract shared with Group 4 |
| `contract/golden-games.json` | Frozen reference games, checked against the engine and the API |
| `tools/` | Tournament, load test, traceability and scorecard scripts |

## Settings (.env)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8787 | Port of the API |
| `DB_PATH` | `apps/server/data/replays.db` | SQLite file for replays. Use a permanent disk when deployed. |
| `CORS_ORIGIN` | `http://localhost:5173,http://localhost:4173` | Frontend addresses allowed to call the API |
| `WEB_ROOT` | empty | Folder with the frontend's `dist`. If set, the server also serves the game. |

## Giving the engine to the frontend

```bash
npm run pack:engine      # creates release/uttt-engine-1.0.0.tgz
```

Upload the `.tgz` to a GitHub Release. Group 4 puts it in their `vendor/` folder. Raise the version in `packages/engine/package.json` before packing a new one.

See `docs/team-ownership.md` for who owns which files.
