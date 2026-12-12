import { search, mulberry32 } from './ai.js';
import { replayMoves } from './rules.js';
import type { GameState, Move, Player } from './types.js';

export interface PlyAnalysis {
  ply: number;                // 1-based move number
  player: Player;
  move: Move;
  /** X's estimated chance of winning after this move, 0..1. */
  xWinChance: number;
  /** How much this move changed the mover's chances (negative = lost ground). */
  swing: number;
  bestMove: Move | null;
  turningPoint: boolean;
}
export interface GameAnalysis { plies: PlyAnalysis[]; startXWinChance: number }

const ITER = 1200;
const TURNING_POINT = 0.2;

function evaluate(s: GameState, seed: number): { x: number; best: Move | null } {
  if (s.status === 'X_WON') return { x: 1, best: null };
  if (s.status === 'O_WON') return { x: 0, best: null };
  if (s.status === 'DRAW') return { x: 0.5, best: null };
  const r = search(s, { iterations: ITER, rng: mulberry32(seed) });
  return { x: s.currentPlayer === 'X' ? r.rootValue : 1 - r.rootValue, best: r.move };
}

/** Generator form yields between positions so a server can stay responsive. */
export function* analyzeSteps(firstPlayer: Player, moves: readonly Move[]): Generator<void, GameAnalysis> {
  const evals: { x: number; best: Move | null }[] = [];
  for (let i = 0; i <= moves.length; i++) { evals.push(evaluate(replayMoves(firstPlayer, moves, i), i + 1)); yield; }
  const plies: PlyAnalysis[] = moves.map((move, i) => {
    const player = replayMoves(firstPlayer, moves, i).currentPlayer;
    const delta = evals[i + 1]!.x - evals[i]!.x;
    return { ply: i + 1, player, move, xWinChance: evals[i + 1]!.x, swing: player === 'X' ? delta : -delta, bestMove: evals[i]!.best, turningPoint: false };
  });
  [...plies].filter((p) => Math.abs(p.swing) >= TURNING_POINT).sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing)).slice(0, 3).forEach((p) => { p.turningPoint = true; });
  return { plies, startXWinChance: evals[0]!.x };
}

export function analyze(firstPlayer: Player, moves: readonly Move[]): GameAnalysis {
  const g = analyzeSteps(firstPlayer, moves);
  for (;;) { const n = g.next(); if (n.done) return n.value; }
}
