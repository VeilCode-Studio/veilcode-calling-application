"use client";
import { useEffect } from "react";

// Re-checks account access so a suspension takes effect on pages that are already open.
export function AccessGuard() {
  useEffect(() => {
    let stopped = false;
    async function check() {
      if (stopped || document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/access", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json();
        if (!data.legacy && data.access?.status === "suspended") { stopped = true; window.location.replace("/suspended"); }
      } catch { /* A failed check never interrupts the workspace. */ }
    }
    const timer = window.setInterval(() => void check(), 15000);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => { stopped = true; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); window.removeEventListener("focus", onVisible); };
  }, []);
  return null;
}
