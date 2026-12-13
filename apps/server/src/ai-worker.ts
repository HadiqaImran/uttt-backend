import { parentPort } from 'node:worker_threads';
import { analyze, chooseMove, search } from '@uttt/engine';
parentPort!.on('message', ({ id, task }) => {
  try {
    const result = task.job === 'ai' ? chooseMove(task.state, task.difficulty, Math.random, task.hardIterations)
      : task.job === 'hint' ? search(task.state, { iterations: 2000, maxMs: 1000 }).move
      : analyze(task.firstPlayer, task.moves);
    parentPort!.postMessage({ id, result });
  } catch { parentPort!.postMessage({ id, failed: true }); }
});
