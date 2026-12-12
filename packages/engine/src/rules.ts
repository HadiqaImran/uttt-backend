import type { GameState, Move, Player, SubBoardStatus, ErrorCode, PlayedMove } from './types.js';

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6],
];
export const other = (p: Player): Player => (p === 'X' ? 'O' : 'X');
const wonBy = (p: Player): SubBoardStatus => (p === 'X' ? 'WON_X' : 'WON_O');

export function initialState(firstPlayer: Player): GameState {
  return {
    cells: Array(81).fill(null), subBoards: Array(9).fill('OPEN'), currentPlayer: firstPlayer, firstPlayer,
    activeSubBoard: null, status: 'IN_PROGRESS', winner: null, winningLine: null, lastMove: null, moveNumber: 0,
  };
}

export const cloneState = (s: GameState): GameState => ({ ...s, cells: s.cells.slice(), subBoards: s.subBoards.slice() });

/** Returns the reason a move is illegal, or null if it is legal. Turn ownership is checked by GameSession. */
export function validateMove(s: GameState, m: Move): ErrorCode | null {
  if (!Number.isInteger(m.subBoard) || !Number.isInteger(m.cell) || m.subBoard < 0 || m.subBoard > 8 || m.cell < 0 || m.cell > 8) return 'INVALID_INPUT';
  if (s.status !== 'IN_PROGRESS') return 'GAME_OVER';
  if (s.subBoards[m.subBoard] !== 'OPEN') return 'SUB_BOARD_CLOSED';
  if (s.activeSubBoard !== null && s.activeSubBoard !== m.subBoard) return 'WRONG_SUB_BOARD';
  if (s.cells[m.subBoard * 9 + m.cell] !== null) return 'CELL_OCCUPIED';
  return null;
}

export function legalMoves(s: GameState): Move[] {
  if (s.status !== 'IN_PROGRESS') return [];
  const out: Move[] = [];
  for (let sb = 0; sb < 9; sb++) {
    if (s.subBoards[sb] !== 'OPEN' || (s.activeSubBoard !== null && s.activeSubBoard !== sb)) continue;
    for (let c = 0; c < 9; c++) if (s.cells[sb * 9 + c] === null) out.push({ subBoard: sb, cell: c });
  }
  return out;
}

/** Sub-board outcome after `player` marked a cell inside it. */
function evaluateSubBoard(cells: (Player | null)[], sb: number, player: Player): SubBoardStatus {
  const base = sb * 9;
  for (const [a, b, c] of LINES) if (cells[base + a] === player && cells[base + b] === player && cells[base + c] === player) return wonBy(player);
  for (let i = 0; i < 9; i++) if (cells[base + i] === null) return 'OPEN';
  return 'DRAWN';
}

function lineStillWinnable(s: GameState, line: readonly number[], p: Player): boolean {
  const mine = wonBy(p);
  return line.every((i) => s.subBoards[i] === 'OPEN' || s.subBoards[i] === mine);
}

/** True while at least one main-board line can still be completed by either player. */
export function anyLineWinnable(s: GameState): boolean {
  return LINES.some((l) => lineStillWinnable(s, l, 'X') || lineStillWinnable(s, l, 'O'));
}

function updateOutcome(s: GameState, player: Player): void {
  const mine = wonBy(player);
  for (const l of LINES) {
    if (s.subBoards[l[0]] === mine && s.subBoards[l[1]] === mine && s.subBoards[l[2]] === mine) {
      s.status = player === 'X' ? 'X_WON' : 'O_WON';
      s.winner = player; s.winningLine = [...l];
      return;
    }
  }
  if (!anyLineWinnable(s)) s.status = 'DRAW';
}

/** Applies a move that is already known to be legal, mutating `s`. */
export function applyUnchecked(s: GameState, m: Move): void {
  const player = s.currentPlayer;
  s.cells[m.subBoard * 9 + m.cell] = player;
  s.subBoards[m.subBoard] = evaluateSubBoard(s.cells, m.subBoard, player);
  if (s.subBoards[m.subBoard] !== 'OPEN') updateOutcome(s, player);
  s.lastMove = { ...m, player };
  s.moveNumber++;
  if (s.status === 'IN_PROGRESS') {
    s.activeSubBoard = s.subBoards[m.cell] === 'OPEN' ? m.cell : null;
    s.currentPlayer = other(player);
  } else s.activeSubBoard = null;
}

export function replayMoves(firstPlayer: Player, moves: readonly Move[], upTo = moves.length): GameState {
  const s = initialState(firstPlayer);
  for (let i = 0; i < upTo; i++) applyUnchecked(s, moves[i]!);
  return s;
}
export type { PlayedMove };
