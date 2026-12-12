import { chooseMove, search, type Rng } from './ai.js';
import { analyze } from './analysis.js';
import { applyUnchecked, cloneState, initialState, legalMoves, other, validateMove } from './rules.js';
import { GameError, type Difficulty, type GameMode, type GameState, type Move, type PlayedMove, type Player } from './types.js';

export interface CreateGameRequest { mode: GameMode; difficulty?: Difficulty; humanSymbol?: Player; firstPlayer?: Player }

/** The full response shape shared by the HTTP API and the offline engine. */
export interface GameView extends GameState {
  gameId: string; mode: GameMode; difficulty: Difficulty | null; humanSymbol: Player | null; aiSymbol: Player | null;
  awaitingAi: boolean; legalMoves: Move[]; history: PlayedMove[];
}

const isPlayer = (v: unknown): v is Player => v === 'X' || v === 'O';

/** One game. Both the server and the frontend's offline mode run exactly this class, so rules cannot diverge. */
export class GameSession {
  readonly mode: GameMode; readonly difficulty: Difficulty | null; readonly humanSymbol: Player | null;
  state: GameState; history: PlayedMove[] = [];

  constructor(readonly gameId: string, req: CreateGameRequest, private rng: Rng = Math.random) {
    if (req?.mode !== 'TWO_PLAYER' && req?.mode !== 'VS_AI') throw new GameError('INVALID_MODE');
    this.mode = req.mode;
    if (req.mode === 'VS_AI') {
      if (req.difficulty !== 'EASY' && req.difficulty !== 'MEDIUM' && req.difficulty !== 'HARD') throw new GameError('INVALID_DIFFICULTY');
      if (req.humanSymbol !== undefined && !isPlayer(req.humanSymbol)) throw new GameError('INVALID_SYMBOL');
      this.difficulty = req.difficulty; this.humanSymbol = req.humanSymbol ?? 'X';
    } else { this.difficulty = null; this.humanSymbol = null; }
    if (req.firstPlayer !== undefined && !isPlayer(req.firstPlayer)) throw new GameError('INVALID_SYMBOL');
    this.state = initialState(req.firstPlayer ?? (rng() < 0.5 ? 'X' : 'O'));
  }

  get aiSymbol(): Player | null { return this.humanSymbol ? other(this.humanSymbol) : null; }
  get awaitingAi(): boolean { return this.state.status === 'IN_PROGRESS' && this.state.currentPlayer === this.aiSymbol; }

  view(): GameView {
    return { ...cloneState(this.state), gameId: this.gameId, mode: this.mode, difficulty: this.difficulty, humanSymbol: this.humanSymbol, aiSymbol: this.aiSymbol,
      awaitingAi: this.awaitingAi, legalMoves: legalMoves(this.state), history: this.history.slice() };
  }

  private apply(m: Move): void {
    const player = this.state.currentPlayer;
    applyUnchecked(this.state, m);
    this.history.push({ subBoard: m.subBoard, cell: m.cell, player });
  }

  /** Human move. moveNumber makes retries safe: re-sending an already-applied move returns the current state. */
  move(input: { player?: unknown; subBoard?: unknown; cell?: unknown; moveNumber?: unknown }): GameView {
    const { player, subBoard, cell, moveNumber } = input ?? {};
    if (!isPlayer(player) || !Number.isInteger(subBoard) || !Number.isInteger(cell) || !Number.isInteger(moveNumber)) throw new GameError('INVALID_INPUT');
    const m = { subBoard: subBoard as number, cell: cell as number };
    const n = moveNumber as number;
    if (n < this.state.moveNumber) {
      const prior = this.history[n];
      if (prior && prior.player === player && prior.subBoard === m.subBoard && prior.cell === m.cell) return this.view();
      if (this.state.status !== 'IN_PROGRESS') throw new GameError('GAME_OVER');
      throw new GameError('STALE_MOVE');
    }
    if (this.state.status !== 'IN_PROGRESS') throw new GameError('GAME_OVER');
    if (n > this.state.moveNumber) throw new GameError('STALE_MOVE');
    if (player !== this.state.currentPlayer || player === this.aiSymbol) throw new GameError('NOT_YOUR_TURN');
    const err = validateMove(this.state, m);
    if (err) throw new GameError(err);
    this.apply(m);
    return this.view();
  }

  /** Checks an AI-turn request. Returns the current view if this turn was already played, otherwise null. */
  beginAiTurn(input?: { moveNumber?: unknown }): GameView | null {
    if (this.mode !== 'VS_AI') throw new GameError('INVALID_MODE');
    const n = input?.moveNumber;
    if (!Number.isInteger(n)) throw new GameError('INVALID_INPUT');
    if ((n as number) < this.state.moveNumber && this.history[n as number]?.player === this.aiSymbol) return this.view();
    if (this.state.status !== 'IN_PROGRESS') throw new GameError('GAME_OVER');
    if (n !== this.state.moveNumber) throw new GameError('STALE_MOVE');
    if (!this.awaitingAi) throw new GameError('NOT_YOUR_TURN');
    return null;
  }

  /** Applies a move the AI chose, through the same validation as any other move. */
  commitAiMove(m: Move): GameView {
    if (validateMove(this.state, m)) throw new GameError('INTERNAL_ERROR');
    this.apply(m);
    return this.view();
  }

  /** Plays the AI's turn. Called separately so the human's mark is shown before the AI starts thinking. */
  aiMove(input?: { moveNumber?: unknown }): GameView {
    return this.beginAiTurn(input) ?? this.commitAiMove(chooseMove(this.state, this.difficulty!, this.rng));
  }

  assertCanHint(): void {
    if (this.state.status !== 'IN_PROGRESS') throw new GameError('GAME_OVER');
    if (this.awaitingAi) throw new GameError('NOT_YOUR_TURN');
  }

  hint(): Move {
    this.assertCanHint();
    return search(this.state, { iterations: 2000, maxMs: 1000, rng: this.rng }).move;
  }

  analysis() {
    if (this.state.status === 'IN_PROGRESS') throw new GameError('NOT_FINISHED');
    return analyze(this.state.firstPlayer, this.history);
  }

  restartRequest(): CreateGameRequest {
    return { mode: this.mode, difficulty: this.difficulty ?? undefined, humanSymbol: this.humanSymbol ?? undefined };
  }
}
