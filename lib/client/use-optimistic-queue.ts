"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  OptimisticBatchQueue,
  OptimisticTaskQueue,
  type OptimisticBatchQueueOptions,
  type OptimisticBatchSnapshot,
  type OptimisticQueueSnapshot,
  type OptimisticQueueTask,
} from "@/lib/client/optimistic-queue";

const EMPTY_SNAPSHOT: OptimisticQueueSnapshot = {
  pendingCount: 0,
  inFlightKeys: new Set<string>(),
};

const EMPTY_BATCH_SNAPSHOT: OptimisticBatchSnapshot = {
  pendingCount: 0,
  inFlightKeys: new Set<string>(),
  activities: [],
  queuedCount: 0,
  savingCount: 0,
};

export function useOptimisticQueue(options?: { concurrency?: number }) {
  const [queue] = useState(() => new OptimisticTaskQueue(options?.concurrency ?? 2));

  const snapshot = useSyncExternalStore(
    queue.subscribe,
    () => queue.getSnapshot(),
    () => EMPTY_SNAPSHOT
  );

  useEffect(() => {
    if (snapshot.pendingCount === 0) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [snapshot.pendingCount]);

  const enqueue = useCallback(
    <T,>(task: OptimisticQueueTask<T>) => queue.enqueue(task),
    [queue]
  );

  const isKeyPending = useCallback(
    (key: string) => snapshot.inFlightKeys.has(key),
    [snapshot.inFlightKeys]
  );

  return {
    enqueue,
    pendingCount: snapshot.pendingCount,
    inFlightKeys: snapshot.inFlightKeys,
    isKeyPending,
  };
}

export function useOptimisticBatchQueue<TPayload>(
  options: Omit<OptimisticBatchQueueOptions<TPayload>, "commitBatch"> & {
    commitBatch: (items: TPayload[]) => Promise<{ ok: boolean; error?: string }>;
  }
) {
  const [queue] = useState(
    () =>
      new OptimisticBatchQueue<TPayload>(options.commitBatch, {
        debounceMs: options.debounceMs,
        maxWaitMs: options.maxWaitMs,
        autoClearDoneMs: options.autoClearDoneMs,
        onBatchError: options.onBatchError,
        onBatchSuccess: options.onBatchSuccess,
      })
  );

  useEffect(() => {
    queue.setHandlers({
      commitBatch: options.commitBatch,
      onBatchError: options.onBatchError,
      onBatchSuccess: options.onBatchSuccess,
    });
  }, [queue, options.commitBatch, options.onBatchError, options.onBatchSuccess]);

  const snapshot = useSyncExternalStore(
    queue.subscribe,
    () => queue.getSnapshot(),
    () => EMPTY_BATCH_SNAPSHOT
  );

  useEffect(() => {
    if (snapshot.pendingCount === 0) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      queue.flushNow();
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [queue, snapshot.pendingCount]);

  useEffect(() => {
    const flush = () => {
      queue.flushNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        queue.flushNow();
      }
    };

    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
      queue.flushNow();
    };
  }, [queue]);

  const enqueue = useCallback(
    (item: {
      key: string;
      label?: string;
      payload: TPayload;
      isNoop?: () => boolean;
      applyOptimistic: () => () => void;
    }) => queue.enqueue(item),
    [queue]
  );

  const flushNow = useCallback(() => queue.flushNow(), [queue]);
  const clearCompleted = useCallback(() => queue.clearCompleted(), [queue]);

  const isKeyPending = useCallback(
    (key: string) => snapshot.inFlightKeys.has(key),
    [snapshot.inFlightKeys]
  );

  return {
    enqueue,
    flushNow,
    clearCompleted,
    pendingCount: snapshot.pendingCount,
    queuedCount: snapshot.queuedCount,
    savingCount: snapshot.savingCount,
    activities: snapshot.activities,
    inFlightKeys: snapshot.inFlightKeys,
    isKeyPending,
  };
}
