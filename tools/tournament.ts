// Plays the AI levels against each other and records real results. Usage: npm run tournament [gamesPerPairing]
import { mkdirSync, writeFileSync } from 'node:fs';
import { GameSession, chooseMove, mulberry32, type Difficulty, type Player } from '../packages/engine/src/index.js';
const N = Number(process.argv[2] ?? 100);
const PAIRS: [Difficulty, Difficulty][] = [['MEDIUM', 'EASY'], ['HARD', 'EASY'], ['HARD', 'MEDIUM']];
let hardMax = 0, hardTotal = 0, hardN = 0;
const rows = PAIRS.map(([a, b], pi) => {
  const rng = mulberry32(1000 + pi); let w = 0, l = 0, d = 0;
  for (let i = 0; i < N; i++) {
    const aSym: Player = i % 2 ? 'O' : 'X';
    const g = new GameSession('t', { mode: 'TWO_PLAYER', firstPlayer: 'X' }, rng);
    while (g.state.status === 'IN_PROGRESS') {
      const lvl = g.state.currentPlayer === aSym ? a : b; const t = performance.now();
      const m = chooseMove(g.state, lvl, rng);
      if (lvl === 'HARD') { const e = performance.now() - t; hardMax = Math.max(hardMax, e); hardTotal += e; hardN++; }
      g.move({ player: g.state.currentPlayer, ...m, moveNumber: g.state.moveNumber });
    }
    if (g.state.winner === aSym) w++; else if (g.state.winner) l++; else d++;
  }
  console.log(`${a} vs ${b}: ${w}W ${l}L ${d}D`);
  return { stronger: a, weaker: b, games: N, wins: w, losses: l, draws: d, winRate: w / N };
});
mkdirSync('docs/evidence/data', { recursive: true });
writeFileSync('docs/evidence/data/tournament.json', JSON.stringify({ rows, hardMoveMsAvg: hardTotal / hardN, hardMoveMsMax: hardMax }, null, 1));
