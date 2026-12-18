import { describe, it, expect, vi, afterEach } from "vitest";
import { OptimisticBatchQueue, OptimisticTaskQueue } from "@/lib/client/optimistic-queue";

function deferred<T>() {
  let resolve!: (val: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("OptimisticTaskQueue", () => {
  it("applies optimistic UI transitions immediately while capping background concurrency", async () => {
    const queue = new OptimisticTaskQueue(2);
    const state = new Map<string, string>();
    const defs = [
      deferred<{ ok: boolean; data?: string }>(),
      deferred<{ ok: boolean; data?: string }>(),
      deferred<{ ok: boolean; data?: string }>(),
      deferred<{ ok: boolean; data?: string }>(),
    ];
    let started = 0;

    for (let i = 0; i < 4; i += 1) {
      const key = `item-${i}`;
      const accepted = queue.enqueue({
        key,
        applyOptimistic: () => {
          state.set(key, "optimistic");
          return () => state.set(key, "rolled-back");
        },
        run: async () => {
          started += 1;
          return defs[i].promise;
        },
        onSuccess: (val) => {
          if (val) state.set(key, val);
        },
      });
      expect(accepted).toBe(true);
    }

    expect(state.size).toBe(4);
    expect(started).toBe(2);
    expect(queue.getSnapshot().pendingCount).toBe(4);

    defs[0].resolve({ ok: true, data: "synced-0" });
    defs[1].resolve({ ok: true, data: "synced-1" });
    await new Promise((r) => setTimeout(r, 0));

    expect(started).toBe(4);
    expect(queue.getSnapshot().pendingCount).toBe(2);

    defs[2].resolve({ ok: true, data: "synced-2" });
    defs[3].resolve({ ok: true, data: "synced-3" });
    await new Promise((r) => setTimeout(r, 0));

    expect(queue.getSnapshot().pendingCount).toBe(0);
    expect(state.get("item-3")).toBe("synced-3");
  });

  it("deduplicates identical in-flight keys and rolls back cleanly on server error or rejection", async () => {
    const queue = new OptimisticTaskQueue(2);
    let published = true;
    const onError = vi.fn();

    const d = deferred<{ ok: boolean; error?: string }>();
    const first = queue.enqueue({
      key: "unpublish:p1",
      applyOptimistic: () => {
        published = false;
        return () => {
          published = true;
        };
      },
      run: () => d.promise,
      onError,
    });

    const duplicate = queue.enqueue({
      key: "unpublish:p1",
      applyOptimistic: () => () => {},
      run: async () => ({ ok: true }),
    });

    expect(first).toBe(true);
    expect(duplicate).toBe(false);
    expect(published).toBe(false);

    d.resolve({ ok: false, error: "Error en DB" });
    await new Promise((r) => setTimeout(r, 0));

    expect(published).toBe(true);
    expect(onError).toHaveBeenCalledWith("Error en DB");
    expect(queue.getSnapshot().pendingCount).toBe(0);

    const thrown = queue.enqueue({
      key: "unpublish:p1",
      applyOptimistic: () => {
        published = false;
        return () => {
          published = true;
        };
      },
      run: async () => {
        throw new Error("Network lost");
      },
      onError,
    });

    expect(thrown).toBe(true);
    await new Promise((r) => setTimeout(r, 0));

    expect(published).toBe(true);
    expect(onError).toHaveBeenCalledWith("Network lost");
    expect(queue.getSnapshot().pendingCount).toBe(0);
  });
});

describe("OptimisticBatchQueue", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("coalesces rapid clicks into one single commitBatch after debounceMs", async () => {
    vi.useFakeTimers();
    const commitBatch = vi.fn(async () => ({ ok: true }));
    const onBatchSuccess = vi.fn();
    const queue = new OptimisticBatchQueue<{ id: string }>(commitBatch, {
      debounceMs: 400,
      maxWaitMs: 1200,
      onBatchSuccess,
    });

    const unmounted = new Set<string>();
    for (let i = 1; i <= 5; i += 1) {
      const id = `prod-${i}`;
      queue.enqueue({
        key: id,
        payload: { id },
        applyOptimistic: () => {
          unmounted.add(id);
          return () => unmounted.delete(id);
        },
      });
    }

    // Immediate UI transition, 0 DB calls so far
    expect(unmounted.size).toBe(5);
    expect(queue.getSnapshot().pendingCount).toBe(5);
    expect(commitBatch).not.toHaveBeenCalled();

    // Advance past debounce
    await vi.advanceTimersByTimeAsync(450);

    expect(commitBatch).toHaveBeenCalledTimes(1);
    expect(commitBatch).toHaveBeenCalledWith([
      { id: "prod-1" },
      { id: "prod-2" },
      { id: "prod-3" },
      { id: "prod-4" },
      { id: "prod-5" },
    ]);
    expect(onBatchSuccess).toHaveBeenCalledTimes(1);
    expect(queue.getSnapshot().pendingCount).toBe(0);
  });

  it("cancels no-op toggles without hitting the backend", async () => {
    vi.useFakeTimers();
    const commitBatch = vi.fn(async () => ({ ok: true }));
    const queue = new OptimisticBatchQueue<{ itemId: string; isAvailable: boolean }>(commitBatch, {
      debounceMs: 400,
      maxWaitMs: 1200,
    });

    let current = true;
    const baseline = true;

    // Flip ON -> OFF
    queue.enqueue({
      key: "item-1",
      payload: { itemId: "item-1", isAvailable: false },
      isNoop: () => current === baseline,
      applyOptimistic: () => {
        current = false;
        return () => {
          current = baseline;
        };
      },
    });
    expect(queue.getSnapshot().pendingCount).toBe(1);

    // Flip OFF -> ON within debounce window -> back to baseline!
    queue.enqueue({
      key: "item-1",
      payload: { itemId: "item-1", isAvailable: true },
      isNoop: () => true,
      applyOptimistic: () => {
        current = true;
        return () => {
          current = baseline;
        };
      },
    });

    expect(current).toBe(true);
    expect(queue.getSnapshot().pendingCount).toBe(0);

    await vi.advanceTimersByTimeAsync(1500);
    expect(commitBatch).not.toHaveBeenCalled();
  });

  it("flushes when maxWaitMs is reached during continuous clicks and supports flushNow()", async () => {
    vi.useFakeTimers();
    const commitBatch = vi.fn(async () => ({ ok: true }));
    const queue = new OptimisticBatchQueue<string>(commitBatch, {
      debounceMs: 400,
      maxWaitMs: 1000,
    });

    // Click every 300ms so debounce keeps resetting, maxWait must trigger at 1000ms
    queue.enqueue({ key: "a", payload: "a", applyOptimistic: () => () => {} });
    await vi.advanceTimersByTimeAsync(300);
    queue.enqueue({ key: "b", payload: "b", applyOptimistic: () => () => {} });
    await vi.advanceTimersByTimeAsync(300);
    queue.enqueue({ key: "c", payload: "c", applyOptimistic: () => () => {} });
    expect(commitBatch).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(450); // total 1050ms > maxWaitMs(1000)
    expect(commitBatch).toHaveBeenCalledTimes(1);
    expect(commitBatch).toHaveBeenCalledWith(["a", "b", "c"]);

    // Test flushNow
    queue.enqueue({ key: "d", payload: "d", applyOptimistic: () => () => {} });
    queue.flushNow();
    await Promise.resolve();
    expect(commitBatch).toHaveBeenCalledTimes(2);
    expect(commitBatch).toHaveBeenLastCalledWith(["d"]);
  });

  it("preserves original baselineRollback across edits and rolls back whole batch on error", async () => {
    vi.useFakeTimers();
    const onBatchError = vi.fn();
    const queue = new OptimisticBatchQueue<{ id: string; status: string }>(
      async () => ({ ok: false, error: "Transaction failed" }),
      {
        debounceMs: 200,
        maxWaitMs: 800,
        onBatchError,
      }
    );

    const status = { p1: "ACTIVE", p2: "ACTIVE" };
    queue.enqueue({
      key: "p1",
      payload: { id: "p1", status: "ARCHIVED" },
      applyOptimistic: () => {
        status.p1 = "ARCHIVED";
        return () => {
          status.p1 = "ACTIVE";
        };
      },
    });
    queue.enqueue({
      key: "p2",
      payload: { id: "p2", status: "ARCHIVED" },
      applyOptimistic: () => {
        status.p2 = "ARCHIVED";
        return () => {
          status.p2 = "ACTIVE";
        };
      },
    });

    expect(status).toEqual({ p1: "ARCHIVED", p2: "ARCHIVED" });

    await vi.advanceTimersByTimeAsync(250);

    expect(status).toEqual({ p1: "ACTIVE", p2: "ACTIVE" });
    expect(onBatchError).toHaveBeenCalledWith("Transaction failed", [
      { id: "p1", status: "ARCHIVED" },
      { id: "p2", status: "ARCHIVED" },
    ]);
    expect(queue.getSnapshot().pendingCount).toBe(0);
    expect(queue.getSnapshot().activities.every((a) => a.status === "error")).toBe(true);
    queue.clearCompleted();
    expect(queue.getSnapshot().activities).toHaveLength(0);
  });

  it("tracks Google Drive-style activity states (queued -> saving -> done -> auto-clear)", async () => {
    vi.useFakeTimers();
    const d = deferred<{ ok: boolean }>();
    const queue = new OptimisticBatchQueue<{ id: string }>(() => d.promise, {
      debounceMs: 1200,
      maxWaitMs: 4000,
      autoClearDoneMs: 3000,
    });

    queue.enqueue({
      key: "p1",
      label: "Desmontar · Café 500g",
      payload: { id: "p1" },
      applyOptimistic: () => () => {},
    });

    expect(queue.getSnapshot().activities[0]).toMatchObject({
      key: "p1",
      label: "Desmontar · Café 500g",
      status: "queued",
    });

    // Advance past 1200ms debounce so batch starts flushing
    await vi.advanceTimersByTimeAsync(1250);
    expect(queue.getSnapshot().activities[0].status).toBe("saving");
    expect(queue.getSnapshot().savingCount).toBe(1);

    d.resolve({ ok: true });
    await Promise.resolve();
    await Promise.resolve();

    expect(queue.getSnapshot().activities[0].status).toBe("done");
    expect(queue.getSnapshot().savingCount).toBe(0);

    // Auto-clear after 3000ms
    await vi.advanceTimersByTimeAsync(3100);
    expect(queue.getSnapshot().activities).toHaveLength(0);
  });
});
