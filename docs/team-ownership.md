# Who owns what (Backend, Group 8)

Each member commits their own files from their own GitHub account and must be able to explain them in the viva.

## Hadiqa Imran (Team Lead, Architecture and Integration)

Sets up the repository and the project configuration, builds the computer opponent (AI) and the game analysis, runs the AI on background threads, starts the server, and releases the engine package for the frontend team.

| File | What it does |
|---|---|
| `package.json` | Project name, the list of libraries, and the npm commands (dev, start, test, pack:engine ...) |
| `package-lock.json` | Exact versions of every library, so everyone installs the same thing |
| `tsconfig.base.json` | TypeScript settings shared by the engine and the server |
| `.gitignore` | Tells Git which files never to save (node_modules, .env, database, builds) |
| `packages/engine/package.json` | Makes the engine its own package, @uttt/engine |
| `packages/engine/tsconfig.json` | TypeScript settings for the engine |
| `apps/server/package.json` | The server package and its libraries (Fastify, CORS, static files) |
| `apps/server/tsconfig.json` | TypeScript settings for the server |
| `.env.example` | Example settings: PORT, DB_PATH, CORS_ORIGIN, WEB_ROOT |
| `README.md` | How to install, run and test the project |
| `.github/workflows/ci.yml` | Makes GitHub run the type check and tests on every push and pull request |
| `packages/engine/src/ai.ts` | The computer opponent: Easy (random), Medium (win or block), Hard (Monte Carlo tree search) |
| `packages/engine/src/analysis.ts` | Replays a finished game, estimates winning chances and finds turning points |
| `packages/engine/src/index.ts` | Exports everything from the engine as one package |
| `apps/server/src/pool.ts` | Pool of background threads that run AI moves, hints and analysis |
| `apps/server/src/ai-worker.ts` | The code that runs inside each background thread |
| `apps/server/src/index.ts` | Starts the server and reads the settings from .env |
| `docs/team-ownership.md` | Who owns which files |

## Bisma Asif (Core Logic)

Builds the heart of the game: the shared types, every rule of Ultimate Tic Tac Toe, and the game session that runs one game from start to end.

| File | What it does |
|---|---|
| `packages/engine/src/types.ts` | Shared types: board, cells, moves, game state, error codes and their messages |
| `packages/engine/src/rules.ts` | All game rules: legal moves, next sub board, sub board and game winner, early draw |
| `packages/engine/src/session.ts` | One game: random first player, human moves with move numbers, AI moves, hints |

## Arij Naveed (API)

Writes the API contract that both teams agreed on, and builds the REST API that turns web requests into calls on the engine.

| File | What it does |
|---|---|
| `docs/openapi.yaml` | The API contract: every address, request and answer, agreed with the frontend |
| `apps/server/src/app.ts` | The REST API: every route, error to HTTP status mapping, CORS, serving the frontend build |

## Rawan Tariq (Database and Data Model)

Builds the session manager that keeps running games in memory, the SQLite replay database, the Docker setup with a permanent disk, and the load test.

| File | What it does |
|---|---|
| `Dockerfile` | Recipe to run the backend in a container, with replays on a permanent disk |
| `.dockerignore` | Files Docker should not copy |
| `apps/server/src/sessions.ts` | Session manager: keeps games in memory, restarts them, removes idle ones after 30 minutes |
| `apps/server/src/replays.ts` | SQLite replay database: saves and loads shared games, no names stored |
| `tools/loadtest.ts` | Plays 10 Hard games at the same time against a running server |
| `docs/evidence/data/load.json` | Measured load-test results |

## Anusha Rizwan (QA and Testing)

Writes all automatic tests (rules, random games, API), the frozen reference games, the AI tournament, the traceability matrix and the scorecard.

| File | What it does |
|---|---|
| `vitest.config.ts` | Settings for the test runner (Vitest) |
| `tools/make-golden.ts` | Script that records the 40 reference games |
| `contract/golden-games.json` | 40 frozen reference games that must always finish the same way |
| `packages/engine/test/rules.test.ts` | Tests for every rule, winning line and error code |
| `packages/engine/test/properties.test.ts` | 3,000 random games, AI legality and the golden games |
| `tools/tournament.ts` | Plays the AI levels against each other and saves the results |
| `docs/evidence/data/tournament.json` | Measured tournament results |
| `apps/server/test/api.test.ts` | Tests every API endpoint over HTTP |
| `tools/trace.ts` | Builds the traceability matrix (requirement to code to test) |
| `docs/traceability.md` | The traceability matrix |
| `tools/scorecard.ts` | Builds the scorecard from the measured results |
| `docs/evidence/scorecard.md` | Scorecard: each requirement with Met or Not met |
