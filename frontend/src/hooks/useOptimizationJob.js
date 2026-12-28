import { useCallback, useEffect, useRef, useState } from "react";
import { startOptimization, optimizationStatus, optimizationResult, validateResult, errMsg } from "../api/client";
/** Submits a job and polls /status every second; blocks duplicate submissions. */
export function useOptimizationJob() {
  const [job, setJob] = useState({ state: "idle", progress: 0, error: null, result: null, seconds: 0 });
  const busy = useRef(false), timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const submit = useCallback(async (body) => {
    if (busy.current) return;
    busy.current = true; const t0 = performance.now();
    setJob({ state: "submitting", progress: 0, error: null, result: null, seconds: 0 });
    const fail = (error) => { clearTimeout(timer.current); busy.current = false; setJob((j) => ({ ...j, state: "failed", error, seconds: (performance.now() - t0) / 1000 })); };
    try {
      const { job_id } = await startOptimization(body);
      const poll = async () => {
        try {
          const s = await optimizationStatus(job_id);
          if (s.state !== "done") setJob((j) => ({ ...j, state: s.state, progress: s.progress ?? 0, seconds: (performance.now() - t0) / 1000 }));
          if (s.state === "failed") return fail(s.error || "Optimization failed");
          if (s.state === "done") {
            const res = await optimizationResult(job_id), bad = validateResult(res);
            if (bad) return fail(bad);
            clearTimeout(timer.current); busy.current = false;
            setJob({ state: "done", progress: 1, error: null, result: res, seconds: (performance.now() - t0) / 1000 });
          } else timer.current = setTimeout(poll, 1000);
        } catch (e) { fail(errMsg(e)); }
      };
      timer.current = setTimeout(poll, 1000);
    } catch (e) { fail(errMsg(e)); }
  }, []);
  return { job, submit, busy: ["submitting", "queued", "running"].includes(job.state) };
}
