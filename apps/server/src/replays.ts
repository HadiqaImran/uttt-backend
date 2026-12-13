import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { GameError, type GameSession, type PlayedMove, type Player } from '@uttt/engine';

/** How a player's mark looks in a shared replay. Uploaded images are never sent to the server. */
export interface SharedMark { kind: 'text' | 'emoji' | 'sticker'; value: string }
export interface Replay { code: string; firstPlayer: Player; status: string; moves: PlayedMove[]; marks: { X: SharedMark; O: SharedMark }; createdAt: string }

const validMark = (m: any): m is SharedMark =>
  m && ['text', 'emoji', 'sticker'].includes(m.kind) && typeof m.value === 'string' && m.value.length > 0 && m.value.length <= 32;

/** Stores finished games only, with no names and no account data. */
export class ReplayStore {
  private db: DatabaseSync;
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(`CREATE TABLE IF NOT EXISTS replays (
      code TEXT PRIMARY KEY, first_player TEXT NOT NULL CHECK (first_player IN ('X','O')),
      status TEXT NOT NULL, moves TEXT NOT NULL, marks TEXT NOT NULL, created_at TEXT NOT NULL)`);
  }
  save(game: GameSession, marks: unknown): Replay {
    if (game.state.status === 'IN_PROGRESS') throw new GameError('NOT_FINISHED');
    const m = marks as { X?: unknown; O?: unknown } | undefined;
    if (!validMark(m?.X) || !validMark(m?.O)) throw new GameError('INVALID_INPUT');
    const r: Replay = { code: randomBytes(5).toString('hex'), firstPlayer: game.state.firstPlayer, status: game.state.status, moves: game.history, marks: { X: m.X, O: m.O }, createdAt: new Date().toISOString() };
    this.db.prepare('INSERT INTO replays VALUES (?,?,?,?,?,?)').run(r.code, r.firstPlayer, r.status, JSON.stringify(r.moves), JSON.stringify(r.marks), r.createdAt);
    return r;
  }
  get(code: string): Replay {
    const row = this.db.prepare('SELECT * FROM replays WHERE code = ?').get(code) as any;
    if (!row) throw new GameError('GAME_NOT_FOUND');
    return { code: row.code, firstPlayer: row.first_player, status: row.status, moves: JSON.parse(row.moves), marks: JSON.parse(row.marks), createdAt: row.created_at };
  }
  close(): void { this.db.close(); }
}
