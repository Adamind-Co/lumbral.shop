"use client";

import { useEffect, useState } from "react";

const TICK_MS = 30_000;

/**
 * Current time that stays true on a screen left open for hours. Browsers slow
 * down timers in background tabs and stop them while the device sleeps, so it
 * also refreshes when the person comes back to the page.
 */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const tick = () => setNow(new Date());
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, []);

  return now;
}
