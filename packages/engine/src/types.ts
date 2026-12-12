/** Logical player identity. What a player LOOKS like (emoji, sticker...) is a frontend concern. */
export type Player = 'X' | 'O';
export type SubBoardStatus = 'OPEN' | 'WON_X' | 'WON_O' | 'DRAWN';
export type GameStatus = 'IN_PROGRESS' | 'X_WON' | 'O_WON' | 'DRAW';
export type GameMode = 'TWO_PLAYER' | 'VS_AI';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface Move { subBoard: number; cell: number }
export interface PlayedMove extends Move { player: Player }

export interface GameState {
  /** 81 entries, index = subBoard * 9 + cell. */
  cells: (Player | null)[];
  subBoards: SubBoardStatus[];
  currentPlayer: Player;
  firstPlayer: Player;
  /** Index of the sub-board that must be played in, or null for a free move. */
  activeSubBoard: number | null;
  status: GameStatus;
  winner: Player | null;
  /** The three main-board indices that won the game, if any. */
  winningLine: number[] | null;
  lastMove: PlayedMove | null;
  moveNumber: number;
}

export type ErrorCode =
  | 'INVALID_INPUT' | 'INVALID_MODE' | 'INVALID_DIFFICULTY' | 'INVALID_SYMBOL'
  | 'GAME_NOT_FOUND' | 'GAME_OVER' | 'NOT_YOUR_TURN' | 'CELL_OCCUPIED'
  | 'SUB_BOARD_CLOSED' | 'WRONG_SUB_BOARD' | 'STALE_MOVE' | 'NOT_FINISHED' | 'INTERNAL_ERROR';

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_INPUT: 'The request is missing a value or has one out of range.',
  INVALID_MODE: 'Choose TWO_PLAYER or VS_AI.',
  INVALID_DIFFICULTY: 'Choose EASY, MEDIUM or HARD.',
  INVALID_SYMBOL: 'Choose X or O.',
  GAME_NOT_FOUND: 'This game no longer exists. Start a new game.',
  GAME_OVER: 'The game has ended.',
  NOT_YOUR_TURN: 'It is not your turn.',
  CELL_OCCUPIED: 'This cell is already taken.',
  SUB_BOARD_CLOSED: 'That board is already finished.',
  WRONG_SUB_BOARD: 'You must play in the highlighted board.',
  STALE_MOVE: 'The board changed. Showing the latest position.',
  NOT_FINISHED: 'Finish the game first.',
  INTERNAL_ERROR: 'Something went wrong in the game engine. Start a new game.',
};

export class GameError extends Error {
  constructor(public readonly code: ErrorCode) { super(ERROR_MESSAGES[code]); }
}
