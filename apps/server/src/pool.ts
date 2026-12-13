import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { GameError, HARD_ITERATIONS } from '@uttt/engine';

interface Job { id: number; task: unknown; ok: (v: any) => void; no: (e: unknown) => void }

/** Runs AI work on worker threads so one Hard move can't delay every other player's request. */
export class AiPool {
  private idle: Worker[] = []; private all: Worker[] = []; private queue: Job[] = []; private active = new Map<Worker, Job>(); private n = 0;
  constructor(private size = Math.max(1, availableParallelism() - 1)) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./ai-worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] });
      w.on('message', (m) => {
        const job = this.active.get(w)!; this.active.delete(w); this.idle.push(w);
        if (m.failed) job.no(new GameError('INTERNAL_ERROR')); else job.ok(m.result);
        this.pump();
      });
      w.unref(); this.all.push(w); this.idle.push(w);
    }
  }
  /** Hard search budget, shrunk when many games are waiting so every player still gets a reply within 3 s. */
  hardIterations(): number { const waiting = this.queue.length + this.active.size + 1; return Math.max(1500, Math.floor(HARD_ITERATIONS * Math.min(1, this.size / waiting))); }
  run<T>(task: unknown): Promise<T> { return new Promise((ok, no) => { this.queue.push({ id: ++this.n, task, ok, no }); this.pump(); }); }
  private pump(): void {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!, job = this.queue.shift()!;
      this.active.set(w, job); w.postMessage({ id: job.id, task: job.task });
    }
  }
  async close(): Promise<void> { await Promise.all(this.all.map((w) => w.terminate())); }
}
