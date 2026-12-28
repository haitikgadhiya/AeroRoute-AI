import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";
import { download, toCSV } from "../utils/geo";
const pct = (a, b) => (b ? `${(((a - b) / b) * 100).toFixed(1)}%` : "—");
export default function MetricsDashboard({ result, previous, selected, picks, onSelect, sample, capacity, envInfo, wind }) {
  if (!result) return <section className="panel"><h3>Analytics</h3><p className="note">Run the optimizer to see metrics. Nothing is shown until the backend returns a validated result.</p></section>;
  const m = selected.metrics, base = result.baseline?.metrics;
  const data = result.routes.map((r, i) => ({ i, energy: +r.metrics.energy_wh.toFixed(2), time: +r.metrics.time_s.toFixed(1), clr: +r.metrics.clearance_m.toFixed(1) }));
  const row = { energy_wh: m.energy_wh, time_s: m.time_s, distance_m: m.distance_m, min_clearance_m: m.clearance_m, waypoints: selected.points.length - 2,
    rejected_candidates: result.stats?.rejected ?? "", evaluated_candidates: result.stats?.evaluated ?? "", wind_speed: wind.speed, wind_from_deg: wind.from_deg };
  const K = ({ k, v }) => <div className="kpi"><small>{k}</small><b>{v}</b></div>;
  return (
    <section className="panel"><h3>Performance analytics</h3>
      <div className="kpis">
        <K k="Energy" v={`${m.energy_wh.toFixed(1)} Wh`} /><K k="Delivery time" v={`${m.time_s.toFixed(0)} s`} />
        <K k="Distance" v={`${m.distance_m.toFixed(0)} m`} /><K k="Min clearance" v={`${m.clearance_m.toFixed(1)} m`} />
        <K k="Battery left (plan)" v={`${(capacity - m.energy_wh).toFixed(1)} Wh`} /><K k="Waypoints" v={selected.points.length - 2} />
        <K k="Rejected candidates" v={`${result.stats?.rejected ?? "?"}/${result.stats?.evaluated ?? "?"}`} />
        <K k="Live battery" v={sample ? `${Math.max(0, (sample.battery / capacity) * 100).toFixed(0)}%` : "—"} />
      </div>
      <div className="pick">{[["energy", "Lowest energy"], ["time", "Fastest"], ["clearance", "Max clearance"], ["balanced", "Balanced"]].map(([k, l]) =>
        <button key={k} className={"btn" + (selected === result.routes[picks[k]] ? " primary" : "")} onClick={() => onSelect(picks[k])}>{l}</button>)}</div>
      <div style={{ height: 190 }}><ResponsiveContainer><ScatterChart margin={{ left: -10, right: 10 }}>
        <CartesianGrid stroke="#22324a" /><XAxis dataKey="energy" name="Energy" unit=" Wh" stroke="#8aa0bd" /><YAxis dataKey="time" name="Time" unit=" s" stroke="#8aa0bd" /><ZAxis dataKey="clr" range={[40, 160]} name="Clearance" unit=" m" />
        <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "#101826", border: "1px solid #2f4666" }} />
        <Scatter data={data} fill="#4cc9f0" onClick={(d) => onSelect(d.i)} /></ScatterChart></ResponsiveContainer></div>
      <p className="note">Feasible routes (bubble size = clearance). Click a point to select.</p>
      <h4>Baseline (climb–cruise–descend above all obstacles)</h4>
      {base ? (base.feasible ? <p>Energy {pct(m.energy_wh, base.energy_wh)} · Time {pct(m.time_s, base.time_s)} vs baseline ({base.energy_wh.toFixed(1)} Wh, {base.time_s.toFixed(0)} s)</p>
        : <p className="err">Baseline infeasible ({(base.reasons || []).join(", ")}) — no percentage comparison.</p>) : <p className="note">No baseline returned.</p>}
      {previous && <><h4>Weather impact (before → after replan)</h4><p>Energy {previous.metrics.energy_wh.toFixed(1)} → {m.energy_wh.toFixed(1)} Wh · Time {previous.metrics.time_s.toFixed(0)} → {m.time_s.toFixed(0)} s</p></>}
      <div className="row">
        <button className="btn" onClick={() => download("route.json", JSON.stringify({ frame: "local metres (E,N,Up)", points: selected.points, metrics: m }, null, 2))}>Route JSON</button>
        <button className="btn" onClick={() => download("metrics.csv", toCSV([row]), "text/csv")}>Metrics CSV</button>
        <button className="btn" onClick={() => download("mission_summary.json", JSON.stringify({ warning: "Simulation and research only. Not for real flight.", environment: envInfo, wind: { ...wind, source: "synthetic/manual" }, metrics: m, model: "Physics-inspired momentum-theory model; not validated" }, null, 2))}>Mission summary</button>
      </div>
      <p className="warn">⚠ Simulation and research use only. Never use for real flight planning or hardware control. GeoJSON export awaits the Stage 2 backend (needs projection).</p>
    </section>);
}
