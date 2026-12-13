import { randomUUID } from 'node:crypto';
import { GameError, GameSession, type CreateGameRequest } from '@uttt/engine';

export const INACTIVITY_MS = 30 * 60 * 1000;

/** Session Manager: creates, finds and removes games, and expires abandoned ones. */
export class SessionManager {
  private games = new Map<string, { game: GameSession; lastActive: number }>();
  constructor(private ttl = INACTIVITY_MS, private now: () => number = Date.now) {}

  create(req: CreateGameRequest): GameSession {
    const game = new GameSession(randomUUID(), req);
    this.games.set(game.gameId, { game, lastActive: this.now() });
    return game;
  }
  get(id: string): GameSession {
    const e = this.games.get(id);
    if (!e) throw new GameError('GAME_NOT_FOUND');
    e.lastActive = this.now();
    return e.game;
  }
  remove(id: string): void { this.get(id); this.games.delete(id); }
  restart(id: string): GameSession { const req = this.get(id).restartRequest(); this.games.delete(id); return this.create(req); }
  sweep(): number {
    let removed = 0;
    for (const [id, e] of this.games) if (this.now() - e.lastActive > this.ttl) { this.games.delete(id); removed++; }
    return removed;
  }
  get size(): number { return this.games.size; }
}
