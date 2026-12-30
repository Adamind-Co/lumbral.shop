"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const STALE_AFTER_MS = 2 * 60_000;

/** Reloads the page's data when the person comes back to a tab left open for a while. */
export function RefreshOnReturn() {
  const router = useRouter();

  useEffect(() => {
    let loadedAt = Date.now();
    const onReturn = () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt < STALE_AFTER_MS) return;
      loadedAt = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [router]);

  return null;
}
