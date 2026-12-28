import { Cpu, RefreshCw } from "lucide-react";
const F = ({ label, v, set, step = 1, min, max }) => (
  <label className="f"><span>{label}</span><input type="number" value={v} step={step} min={min} max={max} onChange={(e) => set(+e.target.value)} /></label>);
export default function OptimizationPanel({ nsga, setNsga, weights, setWeights, job, busy, canRun, onOptimize, onReplan, hasResult }) {
  const n = (k) => (v) => setNsga({ ...nsga, [k]: v });
  const wt = (k) => (e) => setWeights({ ...weights, [k]: +e.target.value });
  return (
    <section className="panel"><h3>NSGA-II optimization</h3>
      <div className="grid2">
        <F label="Population" v={nsga.pop_size} set={n("pop_size")} min={8} max={200} />
        <F label="Generations" v={nsga.n_gen} set={n("n_gen")} min={1} max={200} />
        <F label="Waypoints" v={nsga.n_waypoints} set={n("n_waypoints")} min={1} max={10} />
        <F label="Seed" v={nsga.seed} min={0} max={2147483647} set={n("seed")} />
      </div>
      {["energy", "time", "safety"].map((k) => (
        <label className="f" key={k}><span>Weight: {k} ({weights[k].toFixed(2)})</span><input type="range" min="0" max="1" step="0.05" value={weights[k]} onChange={wt(k)} /></label>))}
      <p className="note">Weights determine the balanced choice among feasible routes.</p>
      <div className="row">
        <button className="btn primary" disabled={busy || !canRun} onClick={onOptimize}><Cpu size={14} /> Optimize</button>
        <button className="btn" disabled={busy || !canRun || !hasResult} onClick={onReplan}><RefreshCw size={14} /> Replan</button>
      </div>
      {job.state !== "idle" && (<div className="status"><div className="bar"><i style={{ width: `${Math.round(job.progress * 100)}%` }} /></div>
        <small>{job.state} · {job.seconds.toFixed(1)} s</small>{job.error && <div className="err">{job.error}</div>}</div>)}
    </section>);
}
