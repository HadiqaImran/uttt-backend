import { LINES, applyUnchecked, cloneState, legalMoves, other } from './rules.js';
import type { Difficulty, GameState, Move, Player } from './types.js';

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(a: T[], r: Rng): T => a[Math.floor(r() * a.length)]!;

/** A legal move that would complete three in a row for `p` inside its sub-board. */
function completing(s: GameState, moves: Move[], p: Player): Move[] {
  return moves.filter((m) => LINES.some((l) => l.includes(m.cell) && l.every((c) => c === m.cell || s.cells[m.subBoard * 9 + c] === p)));
}

export function easyMove(s: GameState, r: Rng): Move { return pick(legalMoves(s), r); }

export function mediumMove(s: GameState, r: Rng): Move {
  const moves = legalMoves(s);
  const win = completing(s, moves, s.currentPlayer);
  if (win.length) return pick(win, r);
  const block = completing(s, moves, other(s.currentPlayer));
  return pick(block.length ? block : moves, r);
}

interface Node { move: Move | null; parent: Node | null; children: Node[]; untried: Move[]; visits: number; wins: number; mover: Player | null }
export interface SearchOptions { iterations?: number; maxMs?: number; rng?: Rng }
/** winRate: value of the best move for the player to move. rootValue: visit-weighted value of the position (less biased). */
export interface SearchResult { move: Move; winRate: number; rootValue: number; iterations: number }

function scoreFor(s: GameState, p: Player): number {
  if (s.winner === p) return 1;
  return s.winner === null ? 0.5 : 0;
}

/** Playout policy: finish a sub-board when possible, otherwise random. Stronger than pure random at little cost. */
function playout(s: GameState, r: Rng): void {
  while (s.status === 'IN_PROGRESS') {
    const moves = legalMoves(s);
    const win = r() < 0.5 ? completing(s, moves, s.currentPlayer) : [];
    applyUnchecked(s, pick(win.length ? win : moves, r));
  }
}

/** Monte Carlo tree search (UCT) from the position's current player. */
export function search(root: GameState, opts: SearchOptions = {}): SearchResult {
  const r = opts.rng ?? Math.random;
  const iterations = opts.iterations ?? 3000;
  const deadline = opts.maxMs ? performance.now() + opts.maxMs : Infinity;
  const rootNode: Node = { move: null, parent: null, children: [], untried: legalMoves(root), visits: 0, wins: 0, mover: null };
  let i = 0;
  for (; i < iterations; i++) {
    if ((i & 63) === 0 && performance.now() > deadline) break;
    const s = cloneState(root);
    let n = rootNode;
    while (n.untried.length === 0 && n.children.length > 0) {
      const logN = Math.log(n.visits);
      let best = n.children[0]!, bestV = -Infinity;
      for (const c of n.children) {
        const v = c.wins / c.visits + 1.2 * Math.sqrt(logN / c.visits);
        if (v > bestV) { bestV = v; best = c; }
      }
      n = best;
      applyUnchecked(s, n.move!);
    }
    if (n.untried.length > 0) {
      const idx = Math.floor(r() * n.untried.length);
      const m = n.untried.splice(idx, 1)[0]!;
      const mover = s.currentPlayer;
      applyUnchecked(s, m);
      const child: Node = { move: m, parent: n, children: [], untried: legalMoves(s), visits: 0, wins: 0, mover };
      n.children.push(child);
      n = child;
    }
    playout(s, r);
    for (let b: Node | null = n; b; b = b.parent) {
      b.visits++;
      if (b.mover) b.wins += scoreFor(s, b.mover);
    }
  }
  let best = rootNode.children[0]!;
  for (const c of rootNode.children) if (c.visits > best.visits) best = c;
  const rootValue = rootNode.children.reduce((a, c) => a + c.wins, 0) / Math.max(1, rootNode.children.reduce((a, c) => a + c.visits, 0));
  return { move: best.move!, winRate: best.wins / best.visits, rootValue, iterations: i };
}

export const HARD_ITERATIONS = 10000;
export const HARD_MAX_MS = 1500;

export function chooseMove(s: GameState, d: Difficulty, r: Rng = Math.random, hardIterations = HARD_ITERATIONS): Move {
  if (d === 'EASY') return easyMove(s, r);
  if (d === 'MEDIUM') return mediumMove(s, r);
  return search(s, { iterations: hardIterations, maxMs: HARD_MAX_MS, rng: r }).move;
}
