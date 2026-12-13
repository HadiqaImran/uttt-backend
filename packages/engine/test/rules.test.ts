import { describe, expect, it } from 'vitest';
import { LINES, applyUnchecked, GameError, GameSession, initialState, legalMoves, mulberry32, validateMove, type GameState, type Player } from '../src/index.js';

const fresh = (p: Player = 'X') => initialState(p);
function withSubs(subs: GameState['subBoards'], p: Player = 'X'): GameState { const s = fresh(p); s.subBoards = subs.slice(); return s; }

describe('turn order [REQ-ENG-1.1, REQ-PLAYER10]', () => {
  it('starts with the requested first player and a free move', () => {
    const s = fresh('O');
    expect(s.currentPlayer).toBe('O');
    expect(s.activeSubBoard).toBeNull();
    expect(legalMoves(s)).toHaveLength(81);
  });
  it('random first player produces both X and O', () => {
    const r = mulberry32(7); const seen = new Set<Player>();
    for (let i = 0; i < 50; i++) seen.add(new GameSession('g', { mode: 'TWO_PLAYER' }, r).state.firstPlayer);
    expect([...seen].sort()).toEqual(['O', 'X']);
  });
});

describe('next sub-board [REQ-ENG-2.2]', () => {
  it('cell index selects the next sub-board', () => { const s = fresh(); applyUnchecked(s, { subBoard: 4, cell: 2 }); expect(s.activeSubBoard).toBe(2); expect(s.currentPlayer).toBe('O'); });
  it('won target gives a free move', () => { const s = fresh(); s.subBoards[2] = 'WON_O'; applyUnchecked(s, { subBoard: 4, cell: 2 }); expect(s.activeSubBoard).toBeNull(); expect(legalMoves(s).every((m) => m.subBoard !== 2)).toBe(true); });
  it('drawn target gives a free move', () => { const s = fresh(); s.subBoards[2] = 'DRAWN'; applyUnchecked(s, { subBoard: 4, cell: 2 }); expect(s.activeSubBoard).toBeNull(); });
  it('winning a sub-board while pointing at itself gives a free move', () => {
    const s = fresh(); s.cells[4 * 9 + 3] = 'X'; s.cells[4 * 9 + 5] = 'X';
    applyUnchecked(s, { subBoard: 4, cell: 4 });
    expect(s.subBoards[4]).toBe('WON_X'); expect(s.activeSubBoard).toBeNull();
  });
});

describe('sub-board outcome [REQ-ENG-3.1]', () => {
  it.each(LINES.map((l, i) => [i, l] as const))('line %i wins a sub-board', (_i, l) => {
    const s = fresh(); s.cells[l[0]] = 'X'; s.cells[l[1]] = 'X';
    applyUnchecked(s, { subBoard: 0, cell: l[2] });
    expect(s.subBoards[0]).toBe('WON_X');
  });
  it('full sub-board with no line is drawn', () => {
    const s = fresh(); const m: (Player | null)[] = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', null];
    m.forEach((v, i) => { s.cells[i] = v; });
    applyUnchecked(s, { subBoard: 0, cell: 8 });
    expect(s.subBoards[0]).toBe('DRAWN');
  });
});

describe('game outcome [REQ-ENG-3.2]', () => {
  it.each(LINES.map((l, i) => [i, l] as const))('main line %i wins the game', (_i, l) => {
    const s = fresh(); s.subBoards[l[0]] = 'WON_X'; s.subBoards[l[1]] = 'WON_X';
    const b = l[2] * 9; s.cells[b] = 'X'; s.cells[b + 1] = 'X';
    applyUnchecked(s, { subBoard: l[2], cell: 2 });
    expect(s.status).toBe('X_WON'); expect(s.winner).toBe('X'); expect(s.winningLine).toEqual([...l]); expect(legalMoves(s)).toEqual([]);
  });
  it('ends in an early draw when no line is left, even with an open sub-board', () => {
    // X O X / X O O / O X [open]: every main line is blocked for both players once sub-board 7 is decided
    const s = withSubs(['WON_X', 'WON_O', 'WON_X', 'WON_X', 'WON_O', 'WON_O', 'WON_O', 'OPEN', 'OPEN']);
    s.cells[7 * 9] = 'O'; s.cells[7 * 9 + 1] = 'O'; s.currentPlayer = 'X'; s.cells[7*9+3]='X'; s.cells[7*9+4]='X';
    // Before: column 1 (1,4,7) still open for O, and diagonal 2-4-6 is mixed. X takes sub-board 7.
    applyUnchecked(s, { subBoard: 7, cell: 5 });
    expect(s.subBoards[7]).toBe('WON_X'); expect(s.subBoards[8]).toBe('OPEN'); expect(s.status).toBe('DRAW');
  });
  it('stays in progress while a line is winnable', () => {
    const s = withSubs(['WON_X', 'WON_O', 'WON_X', 'WON_X', 'WON_O', 'WON_O', 'WON_O', 'OPEN', 'OPEN']);
    s.cells[7 * 9] = 'O'; s.cells[7 * 9 + 1] = 'O'; s.currentPlayer = 'O'; applyUnchecked(s, { subBoard: 7, cell: 8 });
    expect(s.status).toBe('IN_PROGRESS');
  });
});

describe('invalid moves are specific [REQ-ENG-2.1, REQ-FR2]', () => {
  it('occupied', () => { const s = fresh(); s.cells[0] = 'X'; expect(validateMove(s, { subBoard: 0, cell: 0 })).toBe('CELL_OCCUPIED'); });
  it('wrong board', () => { const s = fresh(); s.activeSubBoard = 3; expect(validateMove(s, { subBoard: 4, cell: 0 })).toBe('WRONG_SUB_BOARD'); });
  it('closed board', () => { const s = fresh(); s.subBoards[1] = 'DRAWN'; expect(validateMove(s, { subBoard: 1, cell: 0 })).toBe('SUB_BOARD_CLOSED'); });
  it('range', () => { expect(validateMove(fresh(), { subBoard: 9, cell: 0 })).toBe('INVALID_INPUT'); expect(validateMove(fresh(), { subBoard: 0, cell: -1 })).toBe('INVALID_INPUT'); });
  it('game over', () => { const s = fresh(); s.status = 'DRAW'; expect(validateMove(s, { subBoard: 0, cell: 0 })).toBe('GAME_OVER'); });
});

const code = (f: () => unknown) => { try { f(); } catch (e) { return (e as GameError).code; } return null; };

describe('GameSession', () => {
  it('rejects bad creation', () => {
    expect(code(() => new GameSession('g', {} as never))).toBe('INVALID_MODE');
    expect(code(() => new GameSession('g', { mode: 'VS_AI' }))).toBe('INVALID_DIFFICULTY');
    expect(code(() => new GameSession('g', { mode: 'VS_AI', difficulty: 'HARD', humanSymbol: 'Z' as never }))).toBe('INVALID_SYMBOL');
  });
  it('honours humanSymbol O and lets the AI open', () => {
    const g = new GameSession('g', { mode: 'VS_AI', difficulty: 'EASY', humanSymbol: 'O', firstPlayer: 'X' }, mulberry32(1));
    expect(g.awaitingAi).toBe(true);
    expect(code(() => g.move({ player: 'O', subBoard: 0, cell: 0, moveNumber: 0 }))).toBe('NOT_YOUR_TURN');
    const v = g.aiMove({ moveNumber: 0 });
    expect(v.moveNumber).toBe(1); expect(v.lastMove?.player).toBe('X'); expect(v.awaitingAi).toBe(false);
  });
  it('rejects the wrong player and leaves state identical', () => {
    const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' });
    const before = JSON.stringify(g.view());
    expect(code(() => g.move({ player: 'O', subBoard: 0, cell: 0, moveNumber: 0 }))).toBe('NOT_YOUR_TURN');
    expect(JSON.stringify(g.view())).toBe(before);
  });
  it('a retried move is idempotent', () => {
    const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' });
    const a = g.move({ player: 'X', subBoard: 0, cell: 4, moveNumber: 0 });
    const b = g.move({ player: 'X', subBoard: 0, cell: 4, moveNumber: 0 });
    expect(b).toEqual(a); expect(b.moveNumber).toBe(1);
  });
  it('a stale different move is refused', () => {
    const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' });
    g.move({ player: 'X', subBoard: 0, cell: 4, moveNumber: 0 });
    expect(code(() => g.move({ player: 'X', subBoard: 4, cell: 1, moveNumber: 0 }))).toBe('STALE_MOVE');
  });
  it('analysis needs a finished game', () => {
    expect(code(() => new GameSession('g', { mode: 'TWO_PLAYER' }).analysis())).toBe('NOT_FINISHED');
  });
});
