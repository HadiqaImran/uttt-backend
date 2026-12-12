// Freezes reference games. Regenerate only when the rules are deliberately changed.
import { writeFileSync } from 'node:fs';
import { GameSession, legalMoves, mulberry32 } from '../packages/engine/src/index.js';
const r = mulberry32(20261109); const games: unknown[] = [];
for (let n = 0; n < 40; n++) {
  const g = new GameSession('g', { mode: 'TWO_PLAYER', firstPlayer: n % 2 ? 'O' : 'X' }, r);
  while (g.state.status === 'IN_PROGRESS') { const l = legalMoves(g.state); g.move({ player: g.state.currentPlayer, ...l[Math.floor(r() * l.length)]!, moveNumber: g.state.moveNumber }); }
  games.push({ firstPlayer: g.state.firstPlayer, moves: g.history.map((m) => [m.subBoard, m.cell]), status: g.state.status, subBoards: g.state.subBoards.join() });
}
writeFileSync('contract/golden-games.json', JSON.stringify({ note: 'Frozen reference games run against the engine and the HTTP API.', games }));
console.log('wrote', games.length);
