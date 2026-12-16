import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { SessionManager } from '../src/sessions.js';
import golden from '../../../contract/golden-games.json';

let app: FastifyInstance;
beforeEach(() => { app = buildApp(); });
afterEach(() => app.close());
const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, body?: unknown) => {
  const r = await app.inject({ method, url: `/api/v1${url}`, ...(body !== undefined ? { payload: body as object } : {}) });
  return { status: r.statusCode, json: r.body ? JSON.parse(r.body) : null };
};
const create = (b: object) => call('POST', '/games', b);

describe('create', () => {
  it('returns id and state', async () => {
    const r = await create({ mode: 'VS_AI', difficulty: 'HARD', humanSymbol: 'O', firstPlayer: 'X' });
    expect(r.status).toBe(201); expect(r.json.gameId).toBeTruthy(); expect(r.json.cells).toHaveLength(81);
    expect(r.json.aiSymbol).toBe('X'); expect(r.json.awaitingAi).toBe(true); expect(r.json.difficulty).toBe('HARD');
  });
  it.each([[{}, 'INVALID_MODE'], [{ mode: 'VS_AI' }, 'INVALID_DIFFICULTY'], [{ mode: 'VS_AI', difficulty: 'X' }, 'INVALID_DIFFICULTY'], [{ mode: 'VS_AI', difficulty: 'EASY', humanSymbol: 'Q' }, 'INVALID_SYMBOL']])('%j gives %s', async (b, code) => {
    const r = await create(b); expect(r.status).toBe(400); expect(r.json.error.code).toBe(code); expect(r.json.error.message).toBeTruthy();
  });
  it('survives a malformed body', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/v1/games', headers: { 'content-type': 'application/json' }, payload: '{oops' });
    expect(r.statusCode).toBe(400); expect(JSON.parse(r.body).error.code).toBe('INVALID_INPUT');
  });
});

describe('moves', () => {
  it('specific errors leave state unchanged', async () => {
    const g = (await create({ mode: 'TWO_PLAYER', firstPlayer: 'X' })).json; const u = `/games/${g.gameId}`;
    await call('POST', `${u}/moves`, { player: 'X', subBoard: 0, cell: 4, moveNumber: 0 });
    const before = (await call('GET', u)).json;
    expect((await call('POST', `${u}/moves`, { player: 'O', subBoard: 8, cell: 0, moveNumber: 1 })).json.error.code).toBe('WRONG_SUB_BOARD');
    expect((await call('POST', `${u}/moves`, { player: 'X', subBoard: 4, cell: 0, moveNumber: 1 })).json.error.code).toBe('NOT_YOUR_TURN');
    expect((await call('POST', `${u}/moves`, { player: 'O', subBoard: 99, cell: 0, moveNumber: 1 })).json.error.code).toBe('INVALID_INPUT');
    expect((await call('GET', u)).json).toEqual(before);
  });
  it('unknown game', async () => { const r = await call('GET', '/games/nope'); expect(r.status).toBe(404); expect(r.json.error.code).toBe('GAME_NOT_FOUND'); });
  it('golden games replay through HTTP', async () => {
    for (const k of golden.games.slice(0, 15)) {
      const g = (await create({ mode: 'TWO_PLAYER', firstPlayer: k.firstPlayer })).json;
      let v = g;
      for (let i = 0; i < k.moves.length; i++) {
        const r = await call('POST', `/games/${g.gameId}/moves`, { player: v.currentPlayer, subBoard: k.moves[i]![0], cell: k.moves[i]![1], moveNumber: i });
        expect(r.status).toBe(200); v = r.json;
      }
      expect(v.status).toBe(k.status); expect(v.subBoards.join()).toBe(k.subBoards);
      expect((await call('POST', `/games/${g.gameId}/moves`, { player: 'X', subBoard: 0, cell: 0, moveNumber: k.moves.length })).json.error.code).toBe('GAME_OVER');
    }
  });
});

describe('AI flow', () => {
  it('human mark returns before the AI moves, then the AI replies', async () => {
    const g = (await create({ mode: 'VS_AI', difficulty: 'MEDIUM', humanSymbol: 'X', firstPlayer: 'X' })).json; const u = `/games/${g.gameId}`;
    const a = (await call('POST', `${u}/moves`, { player: 'X', subBoard: 4, cell: 4, moveNumber: 0 })).json;
    expect(a.moveNumber).toBe(1); expect(a.awaitingAi).toBe(true);
    const b = (await call('POST', `${u}/ai-move`, { moveNumber: 1 })).json;
    expect(b.moveNumber).toBe(2); expect(b.lastMove.player).toBe('O'); expect(b.lastMove.subBoard).toBe(4);
    expect((await call('POST', `${u}/ai-move`, { moveNumber: 1 })).json.moveNumber).toBe(2); // retry is safe
  });
});

describe('hints', () => {
  it('hint returns a legal move and leaves the game unchanged', async () => {
    const g = (await create({ mode: 'TWO_PLAYER', firstPlayer: 'X' })).json; const u = `/games/${g.gameId}`;
    await call('POST', `${u}/moves`, { player: 'X', subBoard: 0, cell: 4, moveNumber: 0 });
    const before = (await call('GET', u)).json;
    const h = (await call('GET', `${u}/hint`)).json;
    expect(before.legalMoves).toContainEqual(h);
    expect((await call('GET', u)).json).toEqual(before);
  });
});

describe('lifecycle', () => {
  it('end removes, restart replaces', async () => {
    const g = (await create({ mode: 'VS_AI', difficulty: 'EASY' })).json;
    const n = (await call('POST', `/games/${g.gameId}/restart`)).json;
    expect(n.gameId).not.toBe(g.gameId); expect(n.difficulty).toBe('EASY');
    expect((await call('GET', `/games/${g.gameId}`)).status).toBe(404);
    expect((await call('DELETE', `/games/${n.gameId}`)).status).toBe(204);
    expect((await call('GET', `/games/${n.gameId}`)).status).toBe(404);
  });
  it('sweeps inactive games', () => {
    let t = 0; const s = new SessionManager(100, () => t); s.create({ mode: 'TWO_PLAYER' }); t = 50; expect(s.sweep()).toBe(0); t = 200; expect(s.sweep()).toBe(1); expect(s.size).toBe(0);
  });
});

describe('replays', () => {
  const finish = async () => {
    const k = golden.games[0]!; const g = (await create({ mode: 'TWO_PLAYER', firstPlayer: k.firstPlayer })).json; let v = g;
    for (let i = 0; i < k.moves.length; i++) v = (await call('POST', `/games/${g.gameId}/moves`, { player: v.currentPlayer, subBoard: k.moves[i]![0], cell: k.moves[i]![1], moveNumber: i })).json;
    return { g, k };
  };
  it('save and load; no names stored', async () => {
    const { g, k } = await finish();
    const s = await call('POST', `/games/${g.gameId}/replay`, { marks: { X: { kind: 'emoji', value: '🦄' }, O: { kind: 'text', value: 'O' } } });
    expect(s.status).toBe(201);
    const r = await call('GET', `/replays/${s.json.code}`);
    expect(r.json.moves).toHaveLength(k.moves.length); expect(r.json.marks.X.value).toBe('🦄'); expect(JSON.stringify(r.json)).not.toMatch(/name/i);
  });
  it('refuses unfinished games and bad marks', async () => {
    const g = (await create({ mode: 'TWO_PLAYER' })).json;
    expect((await call('POST', `/games/${g.gameId}/replay`, { marks: { X: { kind: 'emoji', value: 'a' }, O: { kind: 'emoji', value: 'b' } } })).json.error.code).toBe('NOT_FINISHED');
    const { g: f } = await finish();
    expect((await call('POST', `/games/${f.gameId}/replay`, { marks: { X: { kind: 'image', value: 'x' } } })).json.error.code).toBe('INVALID_INPUT');
  });
  it('analysis after the game', async () => {
    const { g, k } = await finish();
    const a = await call('GET', `/games/${g.gameId}/analysis`); expect(a.json.plies).toHaveLength(k.moves.length);
  });
});
