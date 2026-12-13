import { describe, expect, it } from 'vitest';
import { GameSession, LINES, analyze, chooseMove, legalMoves, mulberry32, validateMove, type Difficulty } from '../src/index.js';
import golden from '../../../contract/golden-games.json';

describe('random-play invariants', () => {
  it('holds over 3000 full games', () => {
    const r = mulberry32(2026); let wins = 0, draws = 0;
    for (let n = 0; n < 3000; n++) {
      const g = new GameSession('g', { mode: 'TWO_PLAYER' }, r);
      while (g.state.status === 'IN_PROGRESS') {
        const moves = legalMoves(g.state);
        expect(moves.length).toBeGreaterThan(0);
        const m = moves[Math.floor(r() * moves.length)]!;
        expect(validateMove(g.state, m)).toBeNull();
        const before = g.state.currentPlayer;
        g.move({ player: before, ...m, moveNumber: g.state.moveNumber });
        if (g.state.status === 'IN_PROGRESS') expect(g.state.currentPlayer).not.toBe(before);
      }
      expect(g.history.length).toBeLessThanOrEqual(81);
      expect(g.state.cells.filter(Boolean).length).toBe(g.history.length);
      if (g.state.winner) {
        wins++;
        const w = `WON_${g.state.winner}`;
        expect(LINES.some((l) => l.every((i) => g.state.subBoards[i] === w))).toBe(true);
      } else draws++;
    }
    expect(wins).toBeGreaterThan(0); expect(draws).toBeGreaterThan(0);
  });
});

describe('AI [REQ-ENG-4.1]', () => {
  it.each(['EASY', 'MEDIUM', 'HARD'] as Difficulty[])('%s only plays legal moves', (d) => {
    const r = mulberry32(5);
    for (let n = 0; n < 4; n++) {
      const g = new GameSession('g', { mode: 'VS_AI', difficulty: d, humanSymbol: 'X' }, r);
      while (g.state.status === 'IN_PROGRESS') {
        if (g.awaitingAi) g.aiMove({ moveNumber: g.state.moveNumber });
        else { const l = legalMoves(g.state); g.move({ player: 'X', ...l[Math.floor(r() * l.length)]!, moveNumber: g.state.moveNumber }); }
      }
    }
  });
  it('medium takes an available sub-board win', () => {
    const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' });
    g.state.cells[0] = 'X'; g.state.cells[1] = 'X'; g.state.activeSubBoard = 0;
    for (let i = 0; i < 20; i++) expect(chooseMove(g.state, 'MEDIUM', mulberry32(i))).toEqual({ subBoard: 0, cell: 2 });
  });
  it('medium blocks an opponent line', () => {
    const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' });
    g.state.cells[0] = 'O'; g.state.cells[1] = 'O'; g.state.activeSubBoard = 0;
    for (let i = 0; i < 20; i++) expect(chooseMove(g.state, 'MEDIUM', mulberry32(i))).toEqual({ subBoard: 0, cell: 2 });
  });
});

describe('analysis', () => {
  it('produces one entry per move with chances in range and ends at the result', () => {
    const r = mulberry32(9); const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: 'X' }, r);
    while (g.state.status === 'IN_PROGRESS') { const l = legalMoves(g.state); g.move({ player: g.state.currentPlayer, ...l[Math.floor(r() * l.length)]!, moveNumber: g.state.moveNumber }); }
    const a = analyze('X', g.history);
    expect(a.plies).toHaveLength(g.history.length);
    expect(a.plies.every((p) => p.xWinChance >= 0 && p.xWinChance <= 1)).toBe(true);
    expect(a.plies.at(-1)!.xWinChance).toBe(g.state.status === 'X_WON' ? 1 : g.state.status === 'O_WON' ? 0 : 0.5);
    expect(a.plies.filter((p) => p.turningPoint).length).toBeLessThanOrEqual(3);
  });
});

describe('golden games', () => {
  it('replay to the frozen result', () => {
    for (const k of golden.games) {
      const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: k.firstPlayer as 'X' | 'O' });
      k.moves.forEach(([subBoard, cell], i) => g.move({ player: g.state.currentPlayer, subBoard, cell, moveNumber: i }));
      expect(g.state.status).toBe(k.status);
      expect(g.state.subBoards.join()).toBe(k.subBoards);
    }
  });
});
