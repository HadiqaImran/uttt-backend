// Runs N simultaneous Hard games against a real running server. Usage: npm start, then npm run loadtest [concurrent]
import { mkdirSync, writeFileSync } from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:8787/api/v1'; const N = Number(process.argv[2] ?? 10);
const post = async (p: string, b: unknown) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r.json() as any; };
const human: number[] = [], ai: number[] = [];
async function game() {
  let v = await post('/games', { mode: 'VS_AI', difficulty: 'HARD', humanSymbol: 'X' });
  while (v.status === 'IN_PROGRESS') {
    const t = performance.now();
    if (v.awaitingAi) { v = await post(`/games/${v.gameId}/ai-move`, { moveNumber: v.moveNumber }); ai.push(performance.now() - t); }
    else { const m = v.legalMoves[Math.floor(Math.random() * v.legalMoves.length)]; v = await post(`/games/${v.gameId}/moves`, { player: v.currentPlayer, ...m, moveNumber: v.moveNumber }); human.push(performance.now() - t); }
  }
}
await Promise.all(Array.from({ length: N }, game));
const stat = (a: number[]) => { a.sort((x, y) => x - y); return { samples: a.length, p95: a[Math.floor(a.length * 0.95)], max: a.at(-1) }; };
const out = { concurrent: N, humanMoveMs: stat(human), aiMoveMs: stat(ai) };
mkdirSync('docs/evidence/data', { recursive: true }); writeFileSync('docs/evidence/data/load.json', JSON.stringify(out, null, 1)); console.log(out);
