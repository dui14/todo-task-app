import type { Task } from "../App"

/**
 * In-process write queue between the UI and the data layer (no Redis/broker: the app is offline
 * and single-user, an in-memory FIFO is all it needs).
 *
 * - Serial: writes reach SQLite / the Live API in the order the user made them.
 * - Coalescing: consecutive edits of the same task merge into one update (typing a title sends
 *   one write per pause, not one per keystroke). Updates wait `quietMs` after the last edit, but
 *   never more than `maxWaitMs`, so a long typing burst is still saved.
 * - Batching: adds enqueued back to back (copy week/month) become one `addTasks` call, which the
 *   backend runs in a single transaction.
 * - Every enqueue returns a promise for that write, so callers can still await or catch it.
 */

export interface WriteSink {
  addTasks(tasks: Task[]): Promise<void>
  updateTask(id: string, patch: Partial<Task>): Promise<void>
}

interface Deferred {
  promise: Promise<void>
  resolve: () => void
  reject: (e: unknown) => void
}

function deferred(): Deferred {
  let resolve!: () => void
  let reject!: (e: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = res
    reject = rej
  })
  // A caller that does not await must not cause an unhandled rejection; the error is still
  // delivered to anyone who awaits `promise`.
  promise.catch(() => {})
  return { promise, resolve, reject }
}

type Op =
  | { kind: "add"; tasks: Task[]; done: Deferred }
  | { kind: "update"; id: string; patch: Partial<Task>; done: Deferred }
  | { kind: "run"; run: () => Promise<void>; done: Deferred }

export interface WriteQueueOptions {
  quietMs?: number
  maxWaitMs?: number
  now?: () => number
}

export class WriteQueue {
  private ops: Op[] = []
  private draining: Promise<void> | null = null
  private timer: ReturnType<typeof setTimeout> | null = null
  private firstUpdateAt: number | null = null
  private readonly quietMs: number
  private readonly maxWaitMs: number
  private readonly now: () => number
  /** When the user last changed something (used to hold back incoming sync while they type). */
  lastEditAt = 0

  constructor(private readonly sink: WriteSink, opts: WriteQueueOptions = {}) {
    this.quietMs = opts.quietMs ?? 250
    this.maxWaitMs = opts.maxWaitMs ?? 1000
    this.now = opts.now ?? Date.now
  }

  /** Writes not yet confirmed by the backend (queued or in flight). */
  get pending(): number {
    return this.ops.length + (this.draining ? 1 : 0)
  }

  addTasks(tasks: Task[]): Promise<void> {
    if (tasks.length === 0) return Promise.resolve()
    const last = this.ops[this.ops.length - 1]
    if (last?.kind === "add") {
      last.tasks.push(...tasks)
      this.touch(0)
      return last.done.promise
    }
    return this.push({ kind: "add", tasks: [...tasks], done: deferred() }, 0)
  }

  updateTask(id: string, patch: Partial<Task>): Promise<void> {
    const last = this.ops[this.ops.length - 1]
    if (last?.kind === "update" && last.id === id) {
      last.patch = { ...last.patch, ...patch }
      this.touch(this.updateDelay())
      return last.done.promise
    }
    return this.push({ kind: "update", id, patch: { ...patch }, done: deferred() }, this.updateDelay())
  }

  /** Any other write (delete, priorities, dates, import): kept in order, sent right away. */
  run(fn: () => Promise<void>): Promise<void> {
    return this.push({ kind: "run", run: fn, done: deferred() }, 0)
  }

  /** Sends everything now (page hidden or closing) and resolves when the queue is empty. */
  async flush(): Promise<void> {
    this.clearTimer()
    while (this.ops.length > 0 || this.draining) {
      await (this.draining ?? this.drain())
    }
  }

  private push(op: Op, delay: number): Promise<void> {
    this.ops.push(op)
    this.touch(delay)
    return op.done.promise
  }

  private touch(delay: number) {
    this.lastEditAt = this.now()
    this.schedule(delay)
  }

  private updateDelay(): number {
    const now = this.now()
    if (this.firstUpdateAt === null) this.firstUpdateAt = now
    return Math.max(0, Math.min(this.quietMs, this.firstUpdateAt + this.maxWaitMs - now))
  }

  private schedule(delay: number) {
    this.clearTimer()
    this.timer = setTimeout(() => {
      this.timer = null
      void this.drain()
    }, delay)
  }

  private clearTimer() {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private drain(): Promise<void> {
    if (this.draining) return this.draining
    this.firstUpdateAt = null
    this.draining = (async () => {
      while (this.ops.length > 0) {
        const op = this.ops.shift()!
        try {
          if (op.kind === "add") await this.sink.addTasks(op.tasks)
          else if (op.kind === "update") await this.sink.updateTask(op.id, op.patch)
          else await op.run()
          op.done.resolve()
        } catch (e) {
          op.done.reject(e)
        }
      }
    })().finally(() => {
      this.draining = null
    })
    return this.draining
  }
}
