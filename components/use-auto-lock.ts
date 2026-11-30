"use client";

import { useEffect, useRef } from "react";

/** How long an unlocked map waits, with nothing done on the page, before locking itself again. */
export const AUTO_LOCK_MINUTES = 5;

/** Calls `lock` once the page has seen no click, key or wheel for AUTO_LOCK_MINUTES while `unlocked`. */
export function useAutoLock(unlocked: boolean, lock: () => void) {
  const latest = useRef(lock);
  useEffect(() => {
    latest.current = lock;
  });
  useEffect(() => {
    if (!unlocked) return;
    let last = Date.now();
    const active = () => {
      last = Date.now();
    };
    // Checked now and then, and when the tab shows again: a hidden tab's timers lag.
    const check = () => {
      if (Date.now() - last >= AUTO_LOCK_MINUTES * 60_000) latest.current();
    };
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) document.addEventListener(e, active, { capture: true, passive: true });
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, 10_000);
    return () => {
      for (const e of events) document.removeEventListener(e, active, { capture: true });
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [unlocked]);
}
