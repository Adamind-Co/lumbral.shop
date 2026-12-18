export interface OptimisticQueueTask<T = unknown> {
  key: string;
  applyOptimistic: () => () => void;
  run: () => Promise<{ ok: boolean; data?: T; error?: string }>;
  onSuccess?: (data?: T) => void;
  onError?: (message: string) => void;
}

export interface OptimisticQueueSnapshot {
  pendingCount: number;
  inFlightKeys: ReadonlySet<string>;
}

interface InternalQueuedTask<T = unknown> extends OptimisticQueueTask<T> {
  rollback: () => void;
}

/**
 * Sequential-bounded background queue for UI optimistic mutations.
 * Executes optimistic UI transitions synchronously (0ms) while throttling
 * server mutations to `concurrency` in-flight requests so PostgreSQL pools
 * and RSC connections never saturate on rapid multi-clicks.
 */
export class OptimisticTaskQueue {
  private readonly concurrency: number;
  private readonly pendingQueue: InternalQueuedTask[] = [];
  private readonly inFlight = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private activeWorkers = 0;
  private snapshot: OptimisticQueueSnapshot = {
    pendingCount: 0,
    inFlightKeys: new Set<string>(),
  };

  constructor(concurrency = 2) {
    this.concurrency = Math.max(1, Math.floor(concurrency));
  }

  getSnapshot(): OptimisticQueueSnapshot {
    return this.snapshot;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  enqueue<T>(task: OptimisticQueueTask<T>): boolean {
    if (this.inFlight.has(task.key)) {
      return false;
    }

    const rollback = task.applyOptimistic();
    this.inFlight.add(task.key);
    this.pendingQueue.push({
      ...(task as OptimisticQueueTask<unknown>),
      rollback,
    });
    this.emitSnapshot();
    this.pump();
    return true;
  }

  private pump() {
    while (this.activeWorkers < this.concurrency && this.pendingQueue.length > 0) {
      const next = this.pendingQueue.shift();
      if (!next) break;
      this.activeWorkers += 1;
      void this.executeTask(next);
    }
  }

  private async executeTask(task: InternalQueuedTask) {
    try {
      const res = await task.run();
      if (res.ok) {
        task.onSuccess?.(res.data);
      } else {
        task.rollback();
        task.onError?.(res.error || "No se pudo guardar el cambio.");
      }
    } catch (err) {
      task.rollback();
      const msg =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "No se pudo conectar con el servidor.";
      task.onError?.(msg);
    } finally {
      this.activeWorkers = Math.max(0, this.activeWorkers - 1);
      this.inFlight.delete(task.key);
      this.emitSnapshot();
      this.pump();
    }
  }

  private emitSnapshot() {
    this.snapshot = {
      pendingCount: this.inFlight.size,
      inFlightKeys: new Set(this.inFlight),
    };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export type BatchActivityStatus = "queued" | "saving" | "done" | "error";

export interface BatchActivityEntry {
  id: string;
  key: string;
  label: string;
  status: BatchActivityStatus;
  error?: string;
  updatedAt: number;
}

export interface OptimisticBatchSnapshot extends OptimisticQueueSnapshot {
  activities: BatchActivityEntry[];
  queuedCount: number;
  savingCount: number;
}

export interface BatchQueueHandlers<TPayload> {
  commitBatch: (items: TPayload[]) => Promise<{ ok: boolean; error?: string }>;
  onBatchError?: (message: string, items: TPayload[]) => void;
  onBatchSuccess?: (items: TPayload[]) => void;
}

export interface OptimisticBatchQueueOptions<TPayload> extends Partial<BatchQueueHandlers<TPayload>> {
  debounceMs?: number;
  maxWaitMs?: number;
  autoClearDoneMs?: number;
}

interface StagedBatchEntry<TPayload> {
  key: string;
  label: string;
  payload: TPayload;
  baselineRollback: () => void;
}

/**
 * Debounced micro-batching queue for rapid UI changes.
 * Coalesces multiple user clicks during `debounceMs` (bounded by `maxWaitMs`),
 * cancels no-op toggles automatically without hitting the server, exposes a
 * Google Drive-style activity log, and commits all buffered changes inside a
 * single backend transaction.
 */
export class OptimisticBatchQueue<TPayload> {
  private readonly debounceMs: number;
  private readonly maxWaitMs: number;
  private readonly autoClearDoneMs: number;
  private handlers: BatchQueueHandlers<TPayload>;
  private readonly staged = new Map<string, StagedBatchEntry<TPayload>>();
  private readonly inFlightKeys = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private activities: BatchActivityEntry[] = [];
  private activitySeq = 0;

  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private autoClearTimer: ReturnType<typeof setTimeout> | null = null;
  private isFlushing = false;
  private flushRequestedWhileBusy = false;

  private snapshot: OptimisticBatchSnapshot = {
    pendingCount: 0,
    inFlightKeys: new Set<string>(),
    activities: [],
    queuedCount: 0,
    savingCount: 0,
  };

  constructor(
    commitBatch: (items: TPayload[]) => Promise<{ ok: boolean; error?: string }>,
    options?: Omit<OptimisticBatchQueueOptions<TPayload>, "commitBatch">
  ) {
    this.handlers = {
      commitBatch,
      onBatchError: options?.onBatchError,
      onBatchSuccess: options?.onBatchSuccess,
    };
    this.debounceMs = Math.max(20, options?.debounceMs ?? 1200);
    this.maxWaitMs = Math.max(this.debounceMs, options?.maxWaitMs ?? 4000);
    this.autoClearDoneMs = Math.max(0, options?.autoClearDoneMs ?? 3500);
  }

  setHandlers(handlers: BatchQueueHandlers<TPayload>) {
    this.handlers = handlers;
  }

  getSnapshot(): OptimisticBatchSnapshot {
    return this.snapshot;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  enqueue(item: {
    key: string;
    label?: string;
    payload: TPayload;
    isNoop?: () => boolean;
    applyOptimistic: () => () => void;
  }): void {
    this.clearAutoClearTimer();

    const stepRollback = item.applyOptimistic();
    const existing = this.staged.get(item.key);
    const baselineRollback = existing ? existing.baselineRollback : stepRollback;
    const label = item.label?.trim() || item.key;

    if (item.isNoop?.()) {
      this.staged.delete(item.key);
      this.activities = this.activities.filter(
        (a) => !(a.key === item.key && a.status === "queued")
      );
      if (this.staged.size === 0) {
        this.clearTimers();
      }
      this.emitSnapshot();
      return;
    }

    this.staged.set(item.key, {
      key: item.key,
      label,
      payload: item.payload,
      baselineRollback,
    });

    const now = Date.now();
    const queuedIdx = this.activities.findIndex(
      (a) => a.key === item.key && a.status === "queued"
    );
    if (queuedIdx >= 0) {
      this.activities = [
        { ...this.activities[queuedIdx], label, updatedAt: now },
        ...this.activities.filter((_, i) => i !== queuedIdx),
      ].slice(0, 20);
    } else {
      this.activities = [
        {
          id: `act-${++this.activitySeq}`,
          key: item.key,
          label,
          status: "queued" as const,
          updatedAt: now,
        },
        ...this.activities,
      ].slice(0, 20);
    }

    this.scheduleFlush();
    this.emitSnapshot();
  }

  flushNow(): void {
    this.clearTimers();

    if (this.staged.size === 0) {
      return;
    }

    if (this.isFlushing) {
      this.flushRequestedWhileBusy = true;
      return;
    }

    void this.runFlush();
  }

  clearCompleted(): void {
    this.clearAutoClearTimer();
    this.activities = this.activities.filter(
      (a) => a.status === "queued" || a.status === "saving"
    );
    this.emitSnapshot();
  }

  private scheduleFlush() {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
    }
    this.debounceTimer = setTimeout(() => {
      this.flushNow();
    }, this.debounceMs);

    if (this.maxWaitTimer === null) {
      this.maxWaitTimer = setTimeout(() => {
        this.flushNow();
      }, this.maxWaitMs);
    }
  }

  private clearTimers() {
    if (this.debounceTimer !== null) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.maxWaitTimer !== null) {
      clearTimeout(this.maxWaitTimer);
      this.maxWaitTimer = null;
    }
  }

  private clearAutoClearTimer() {
    if (this.autoClearTimer !== null) {
      clearTimeout(this.autoClearTimer);
      this.autoClearTimer = null;
    }
  }

  private scheduleAutoClearDone() {
    this.clearAutoClearTimer();
    const hasPendingOrError = this.activities.some(
      (a) => a.status === "queued" || a.status === "saving" || a.status === "error"
    );
    if (hasPendingOrError || !this.activities.some((a) => a.status === "done")) {
      return;
    }
    if (this.autoClearDoneMs <= 0) return;

    this.autoClearTimer = setTimeout(() => {
      this.autoClearTimer = null;
      this.activities = this.activities.filter((a) => a.status !== "done");
      this.emitSnapshot();
    }, this.autoClearDoneMs);
  }

  private async runFlush(): Promise<void> {
    if (this.staged.size === 0 || this.isFlushing) return;

    this.clearAutoClearTimer();
    this.isFlushing = true;
    const batch = Array.from(this.staged.values());
    this.staged.clear();
    const batchKeys = new Set(batch.map((b) => b.key));
    for (const key of batchKeys) {
      this.inFlightKeys.add(key);
    }

    const nowSaving = Date.now();
    this.activities = this.activities.map((a) =>
      batchKeys.has(a.key) && a.status === "queued"
        ? { ...a, status: "saving", error: undefined, updatedAt: nowSaving }
        : a
    );
    this.emitSnapshot();

    const payloads = batch.map((b) => b.payload);

    try {
      const res = await this.handlers.commitBatch(payloads);
      const nowDone = Date.now();
      if (res.ok) {
        this.activities = this.activities.map((a) =>
          batchKeys.has(a.key) && a.status === "saving"
            ? { ...a, status: "done", updatedAt: nowDone }
            : a
        );
        this.handlers.onBatchSuccess?.(payloads);
        this.scheduleAutoClearDone();
      } else {
        const msg = res.error || "No se pudieron guardar los cambios.";
        for (const entry of batch) {
          if (!this.staged.has(entry.key)) {
            entry.baselineRollback();
          }
        }
        this.activities = this.activities.map((a) =>
          batchKeys.has(a.key) && a.status === "saving"
            ? { ...a, status: "error", error: msg, updatedAt: nowDone }
            : a
        );
        this.handlers.onBatchError?.(msg, payloads);
      }
    } catch (err) {
      const nowErr = Date.now();
      for (const entry of batch) {
        if (!this.staged.has(entry.key)) {
          entry.baselineRollback();
        }
      }
      const msg =
        err instanceof Error && err.message.trim().length > 0
          ? err.message
          : "No se pudo conectar con el servidor.";
      this.activities = this.activities.map((a) =>
        batchKeys.has(a.key) && a.status === "saving"
          ? { ...a, status: "error", error: msg, updatedAt: nowErr }
          : a
      );
      this.handlers.onBatchError?.(msg, payloads);
    } finally {
      for (const key of batchKeys) {
        this.inFlightKeys.delete(key);
      }
      this.isFlushing = false;
      this.emitSnapshot();

      if (this.staged.size > 0 && this.flushRequestedWhileBusy) {
        this.flushRequestedWhileBusy = false;
        void this.runFlush();
      }
    }
  }

  private emitSnapshot() {
    const activeKeys = new Set<string>(this.inFlightKeys);
    for (const key of this.staged.keys()) {
      activeKeys.add(key);
    }
    this.snapshot = {
      pendingCount: activeKeys.size,
      inFlightKeys: activeKeys,
      activities: [...this.activities],
      queuedCount: this.staged.size,
      savingCount: this.inFlightKeys.size,
    };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
