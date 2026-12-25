// Slow jobs done in the background, by a worker (another processor core), so the game doesn't freeze
// while they run. If the browser can't start one, or it breaks, the job is done here instead (slower,
// same result). What a job is sent is copied.
//
// The game makes a worker file, which calls answerJobs, and a lane for it:
//   const lane = new JobLane<Job, Result>(() => new Worker(new URL('./jobs.worker.ts', import.meta.url), { type: 'module' }), runHere);
//   const result = await lane.run(job);
// (The new Worker(new URL(...)) must be written out like that in the game's file, for Vite to find it.)

interface Answer<Result> {
  id: number;
  result?: Result;
  error?: string;
}

/** One worker, and the jobs sent to it that haven't come back yet. Jobs in one lane wait for each other: use a second lane for ones that mustn't. */
export class JobLane<Job, Result> {
  /** (undefined: not started yet, which waits for the first job. null: it can't be.) */
  private worker: Worker | null | undefined;
  private waiting = new Map<number, { resolve: (r: Result) => void; reject: (e: Error) => void }>();
  private nextId = 1;
  private start: () => Worker;
  private runHere: (job: Job) => Result;

  constructor(start: () => Worker, runHere: (job: Job) => Result) {
    this.start = start;
    this.runHere = runHere;
  }

  run(job: Job): Promise<Result> {
    const w = this.getWorker();
    if (!w) return Promise.resolve().then(() => this.runHere(job));
    const id = this.nextId++;
    return new Promise<Result>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      w.postMessage({ id, job });
    }).catch(() => this.runHere(job));
  }

  private getWorker(): Worker | null {
    if (this.worker !== undefined) return this.worker;
    try {
      const worker = this.start();
      this.worker = worker;
      worker.onmessage = (e: MessageEvent<Answer<Result>>) => {
        const w = this.waiting.get(e.data.id);
        this.waiting.delete(e.data.id);
        if (!w) return;
        if (e.data.result) w.resolve(e.data.result);
        else w.reject(new Error(e.data.error ?? 'job failed'));
      };
      // The worker broke: finish what was waiting here instead, and stop using it.
      worker.onerror = () => {
        worker.terminate();
        this.worker = null;
        for (const w of this.waiting.values()) w.reject(new Error('worker failed'));
        this.waiting.clear();
      };
    } catch {
      this.worker = null;
    }
    return this.worker;
  }
}

/**
 * In the worker file: does each job as it comes. `run` returns the result, and the big arrays in it
 * to hand over instead of copying (their .buffer).
 */
export function answerJobs<Job, Result>(run: (job: Job) => [Result, Transferable[]]) {
  const me = self as unknown as {
    onmessage: (e: MessageEvent<{ id: number; job: Job }>) => void;
    postMessage: (msg: Answer<Result>, transfer: Transferable[]) => void;
  };
  me.onmessage = (e) => {
    const { id, job } = e.data;
    try {
      const [result, transfer] = run(job);
      me.postMessage({ id, result }, transfer);
    } catch (err) {
      me.postMessage({ id, error: String(err) }, []);
    }
  };
}
