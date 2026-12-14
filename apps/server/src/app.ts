import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyCors from '@fastify/cors';
import { ERROR_MESSAGES, GameError, type ErrorCode, type GameView } from '@uttt/engine';
import { AiPool } from './pool.js';
import { SessionManager } from './sessions.js';
import { ReplayStore } from './replays.js';

const HTTP: Partial<Record<ErrorCode, number>> = { GAME_NOT_FOUND: 404, GAME_OVER: 409, NOT_YOUR_TURN: 409, STALE_MOVE: 409, CELL_OCCUPIED: 422, SUB_BOARD_CLOSED: 422, WRONG_SUB_BOARD: 422, NOT_FINISHED: 409, INTERNAL_ERROR: 500 };
type IdP = { Params: { id: string } };

export interface AppOptions { sessions?: SessionManager; replays?: ReplayStore; webRoot?: string; pool?: AiPool; corsOrigin?: string[] }

/** Engine Interface: format handling and HTTP mapping only. All game logic lives in @uttt/engine. */
export function buildApp(opts: AppOptions = {}): FastifyInstance {
  const app = Fastify({ logger: false, bodyLimit: 16 * 1024 });
  const sessions = opts.sessions ?? new SessionManager();
  const replays = opts.replays ?? new ReplayStore();
  const pool = opts.pool ?? new AiPool();
  const aiTurns = new Map<string, Promise<GameView>>(); // one AI computation per game, even if a request is retried

  // CORS: lets the frontend call the API from a different address (for example Vite on :5173).
  if (opts.corsOrigin?.length) app.register(fastifyCors, { origin: opts.corsOrigin, methods: ['GET', 'POST', 'DELETE'] });

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof GameError) return reply.status(HTTP[err.code] ?? 400).send({ error: { code: err.code, message: err.message } });
    if (err.statusCode && err.statusCode < 500) return reply.status(400).send({ error: { code: 'INVALID_INPUT', message: ERROR_MESSAGES.INVALID_INPUT } });
    return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: ERROR_MESSAGES.INTERNAL_ERROR } });
  });

  app.register(async (api) => {
    api.get('/health', async () => ({ ok: true, games: sessions.size }));
    api.post('/games', async (req, reply) => reply.status(201).send(sessions.create((req.body ?? {}) as any).view()));
    api.get<IdP>('/games/:id', async (req) => sessions.get(req.params.id).view());
    api.get<IdP>('/games/:id/legal-moves', async (req) => ({ legalMoves: sessions.get(req.params.id).view().legalMoves }));
    api.post<IdP>('/games/:id/moves', async (req) => sessions.get(req.params.id).move(req.body as any));
    api.post<IdP>('/games/:id/ai-move', async (req) => {
      const g = sessions.get(req.params.id);
      const running = aiTurns.get(g.gameId);
      if (running) return running;
      const done = g.beginAiTurn(req.body as any);
      if (done) return done;
      const turn = pool.run<{ subBoard: number; cell: number }>({ job: 'ai', state: g.state, difficulty: g.difficulty, hardIterations: pool.hardIterations() })
        .then((m) => g.commitAiMove(m)).finally(() => aiTurns.delete(g.gameId));
      aiTurns.set(g.gameId, turn);
      return turn;
    });
    api.get<IdP>('/games/:id/hint', async (req) => { const g = sessions.get(req.params.id); g.assertCanHint(); return pool.run({ job: 'hint', state: g.state }); });
    api.get<IdP>('/games/:id/analysis', async (req) => {
      const g = sessions.get(req.params.id);
      if (g.state.status === 'IN_PROGRESS') throw new GameError('NOT_FINISHED');
      return pool.run({ job: 'analysis', firstPlayer: g.state.firstPlayer, moves: g.history });
    });
    api.post<IdP>('/games/:id/restart', async (req, reply) => reply.status(201).send(sessions.restart(req.params.id).view()));
    api.delete<IdP>('/games/:id', async (req, reply) => { sessions.remove(req.params.id); return reply.status(204).send(); });
    api.post<IdP>('/games/:id/replay', async (req, reply) => reply.status(201).send(replays.save(sessions.get(req.params.id), (req.body as any)?.marks)));
    api.get<{ Params: { code: string } }>('/replays/:code', async (req) => replays.get(req.params.code));
  }, { prefix: '/api/v1' });

  const root = opts.webRoot && resolve(opts.webRoot);
  if (root && existsSync(root)) {
    app.register(fastifyStatic, { root });
    app.setNotFoundHandler((req, reply) => req.url.startsWith('/api/')
      ? reply.status(404).send({ error: { code: 'INVALID_INPUT', message: 'Unknown endpoint.' } })
      : reply.sendFile('index.html'));
  }
  const timer = setInterval(() => sessions.sweep(), 60_000); timer.unref();
  app.addHook('onClose', async () => { clearInterval(timer); replays.close(); await pool.close(); });
  return app;
}
