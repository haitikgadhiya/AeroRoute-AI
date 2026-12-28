import { useEffect, useState } from "react";
/** Simulated clock. Pause/resume keep t, so mission state is never corrupted. */
export function useClock(total, speed, playing, onEnd) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!playing) return;
    let raf, last = performance.now();
    const loop = (n) => { const dt = (n - last) / 1000; last = n; setT((x) => Math.min(total, x + dt * speed)); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, total]);
  useEffect(() => { if (playing && t >= total && total > 0) onEnd?.(); }, [t, total, playing]);
  return [t, setT];
}
