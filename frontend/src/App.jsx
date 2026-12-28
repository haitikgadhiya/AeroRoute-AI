import { useEffect, useMemo, useState } from "react";
import { Wifi, WifiOff, Plane } from "lucide-react";
import CityScene from "./components/CityScene";
import { MissionConfig, WeatherControls, SimControls } from "./components/MissionControls";
import OptimizationPanel from "./components/OptimizationPanel";
import MetricsDashboard from "./components/MetricsDashboard";
import { health, loadEnvironment, evaluateRoute, errMsg } from "./api/client";
import { useOptimizationJob } from "./hooks/useOptimizationJob";
import { useClock } from "./hooks/useClock";
import { demoEnvironment } from "./utils/demoCity";
import { perturbWind } from "./utils/geo";
import { prepare, sample as sampleSim, totalTime } from "./utils/sim";
import { defaultMission } from "./data/missionPresets";

const norm = (v) => { const lo = Math.min(...v), r = Math.max(...v) - lo || 1; return v.map((x) => (x - lo) / r); };
function computePicks(routes, w) {
  const E = routes.map((r) => r.metrics.energy_wh), T = routes.map((r) => r.metrics.time_s), C = routes.map((r) => r.metrics.clearance_m);
  const [nE, nT, nC] = [norm(E), norm(T), norm(C)], s = nE.map((_, i) => w.energy * nE[i] + w.time * nT[i] + w.safety * (1 - nC[i]));
  const arg = (a, f) => a.indexOf(f(...a));
  return { energy: arg(E, Math.min), time: arg(T, Math.min), clearance: arg(C, Math.max), balanced: arg(s, Math.min) };
}

export default function App() {
  const [env, setEnv] = useState(demoEnvironment);
  const [up, setUp] = useState(false);
  const [envMsg, setEnvMsg] = useState("");
  const [pickup, setPickup] = useState([...defaultMission.pickup]);
  const [delivery, setDelivery] = useState([...defaultMission.delivery]);
  const [drone, setDrone] = useState({ ...defaultMission.drone });
  const [wind, setWind] = useState({ ...defaultMission.wind });
  const [nsga, setNsga] = useState({ ...defaultMission.nsga });
  const [weights, setWeights] = useState({ energy: 0.4, time: 0.3, safety: 0.3 });
  const [selIdx, setSelIdx] = useState(null);
  const [previous, setPrevious] = useState(null);
  const [camMode, setCamMode] = useState("overview");
  const [resetKey, setResetKey] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState(null);
  const [wxStep, setWxStep] = useState(0);
  const [evalNote, setEvalNote] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [plan, setPlan] = useState(null);
  const { job, submit, busy: polling } = useOptimizationJob();
  const busy = preparing || polling;

  useEffect(() => {
    let alive = true;
    const ping = () => health().then(() => alive && setUp(true)).catch(() => alive && setUp(false));
    ping(); const id = setInterval(ping, 5000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  useEffect(() => {
    if (!up || env.environment_id) return;
    loadEnvironment({ demo: true }).then((e) => { setEnv(e); setEnvMsg(""); })
      .catch((e) => setEnvMsg(`Environment load failed: ${errMsg(e)}`));
  }, [up, env.environment_id]);

  const result = job.result;
  const picks = useMemo(() => (result ? computePicks(result.routes, weights) : null), [result, weights]);
  const selected = result ? result.routes[selIdx ?? picks.balanced] : null;
  const prep = useMemo(() => (selected ? prepare(selected) : null), [selected]);
  const total = prep ? totalTime(prep) : 0;
  const [t, setT] = useClock(total, speed, playing, () => setPlaying(false));
  useEffect(() => { setT(0); setPlaying(false); }, [selected]);
  useEffect(() => {
    setSelIdx(null);
    if (result) setPlaying(true);
  }, [result]);

  const changed = result && JSON.stringify(plan) !== JSON.stringify({ drone, wind, pickup, delivery });
  useEffect(() => { if (changed) setPlaying(false); }, [changed]);
  const usable = drone.battery_wh * (1 - drone.reserve_frac);
  const startBlock = changed ? "Inputs changed. Replan to update the displayed results." : !selected ? "No validated route" : selected.metrics.energy_wh > usable ? "Insufficient battery after reserve" : null;
  const s = prep ? sampleSim(prep, t, plan.drone.battery_wh) : null;
  const status = job.state === "failed" ? "FAILED" : busy ? "PLANNING" : s ? s.state : "IDLE";
  const body = () => ({ environment_id: env.environment_id, start: pickup, goal: delivery, drone, wind: { speed: wind.speed, from_deg: wind.from_deg }, nsga, weights });
  const submitMission = async () => {
    if (busy || !document.getElementById("mission").reportValidity()) return;
    if (!Object.values(weights).some(Boolean)) return setEnvMsg("Choose at least one positive weight.");
    if (pickup.every((v, i) => v === delivery[i])) return setEnvMsg("Choose different pickup and delivery points.");
    setPreparing(true);
    setEvalNote("");
    setEnvMsg("");
    try {
      // Environments are held in backend memory. Reload before each job so a
      // backend restart cannot leave the browser submitting an expired ID.
      const currentEnvironment = await loadEnvironment({ demo: true });
      setEnv(currentEnvironment);
      setPlan({ drone, wind, pickup, delivery });
      await submit({ ...body(), environment_id: currentEnvironment.environment_id });
    } catch (error) {
      setEnvMsg(`Could not prepare environment: ${errMsg(error)}`);
    } finally { setPreparing(false); }
  };
  const downloadResult = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aeroroute-${result.job_id || "result"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const onReplan = () => { setPrevious(selected); submitMission(); };
  const onWeather = async () => {
    const nw = perturbWind(wind, nsga.seed, wxStep + 1); setWxStep(wxStep + 1); setWind(nw); setEvalNote("");
    if (!selected || !env.environment_id) return;
    try {
      const r = await evaluateRoute({ environment_id: env.environment_id, points: selected.points, drone, wind: { speed: nw.speed, from_deg: nw.from_deg } });
      setEvalNote(`Re-evaluated current route in new wind: ${r.metrics.feasible ? "feasible" : "INFEASIBLE (" + (r.metrics.reasons || []).join(", ") + ")"}, ${r.metrics.energy_wh.toFixed(1)} Wh. Use Replan to re-optimize.`);
    }
    catch (e) { setEvalNote(`Re-evaluation failed: ${errMsg(e)}`); }
  };

  const lines = [];
  if (result) {
    if (result.baseline?.metrics.feasible) lines.push({ key: "base", points: result.baseline.points, color: "#8c96a8", dashed: true });
    result.routes.forEach((r, i) => r !== selected && lines.push({ key: "p" + i, points: r.points, color: "#9b6bff", width: 1 }));
    if (previous && previous !== selected) lines.push({ key: "prev", points: previous.points, color: "#ff9f1c", dashed: true, width: 2 });
    lines.push({ key: "sel", points: selected.points, color: "#2ecc71", width: 3, showWaypoints: true });
  }
  return (
    <div className="app">
      <header><div className="brand"><Plane size={18} /> AeroRoute AI <small>Multi-objective drone routing · simulation only</small></div>
        <div className="badges">
          <span className={"badge " + (env.is_synthetic ? "syn" : "real")}>{env.is_synthetic ? "SYNTHETIC DEMO ENV" : "REAL DATA"}</span>
          <span className="badge">{env.crs}</span>
          <span className={"badge " + (up ? "real" : "bad")}>{up ? <Wifi size={12} /> : <WifiOff size={12} />} backend {up ? "online" : "offline"}</span>
        </div></header>
      <main>
        <aside>
          <form id="mission" onSubmit={(e) => e.preventDefault()}><fieldset disabled={busy}>
          <MissionConfig
            drone={drone}
            setDrone={setDrone}
            pickup={pickup}
            setPickup={setPickup}
            delivery={delivery}
            setDelivery={setDelivery}
            bounds={env.bounds}
            wind={wind}
            setWind={setWind}
            nsga={nsga}
            setNsga={setNsga}
          />
          <WeatherControls wind={wind} onSynthetic={onWeather} />
          <OptimizationPanel {...{ nsga, setNsga, weights, setWeights, job, busy }} canRun={up} hasResult={!!result} onOptimize={() => { setPrevious(null); submitMission(); }} onReplan={onReplan} />
          </fieldset></form>
        </aside>
        <section className="center">
          <div className="stage">
            <CityScene env={env} pickup={pickup} delivery={delivery} routes={lines} drone={s} camMode={camMode} resetKey={resetKey} wind={wind} onHover={setHover} />
            <div className="hud">
              <div><small>Status</small><b className={"st " + status}>{status}</b></div>
              <div><small>Sim time</small><b>{t.toFixed(1)} / {total.toFixed(0)} s</b></div>
              <div><small>Battery</small><b>{s ? `${((s.battery / plan.drone.battery_wh) * 100).toFixed(0)}%` : "—"}</b></div>
              <div><small>Progress</small><b>{s ? `${(s.progress * 100).toFixed(0)}%` : "—"}</b></div>
              <div><small>Wind</small><b>{wind.speed} m/s from {wind.from_deg}°</b></div>
            </div>
            {hover && <div className="tip"><b>{hover.kind}</b> {hover.text}</div>}
            {!up && <div className="banner">Backend offline — showing a local synthetic preview. Optimization is disabled (start the API on {import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001"}).</div>}
          </div>
          <SimControls ready={!!selected && !startBlock} playing={playing} setPlaying={setPlaying} onReset={() => { setT(0); setPlaying(false); }}
            onStep={() => setT((x) => Math.min(total, x + 1))} speed={speed} setSpeed={setSpeed} camMode={camMode} setCamMode={setCamMode} onResetCam={() => { setResetKey((k) => k + 1); setCamMode("overview"); }} />
          {startBlock && result && <div className="err">Mission blocked: {startBlock}</div>}
          {envMsg && <div className="err">{envMsg}</div>}
          {evalNote && <div className="note">{evalNote}</div>}
          {result && <div className="note">{playing ? "Playing." : "Stopped."} Backend output: <code>{result.output_file || `output/${result.job_id}.json`}</code> <button className="btn" onClick={downloadResult}>Download JSON</button></div>}
          <div className="legend"><i style={{ background: "#2ecc71" }} />Selected <i style={{ background: "#9b6bff" }} />Alternatives <i style={{ background: "#8c96a8" }} />Baseline (reference) <i style={{ background: "#ff9f1c" }} />Previous (pre-replan) <i style={{ background: "#ff2a4d" }} />Restricted</div>
        </section>
        <aside>
          <MetricsDashboard {...{ result, previous, selected, picks }} wind={plan?.wind ?? wind} onSelect={setSelIdx} sample={s} capacity={plan?.drone.battery_wh ?? drone.battery_wh}
            envInfo={{ source: env.source, retrieved_at: env.retrieved_at, crs: env.crs, synthetic: env.is_synthetic }} />
        </aside>
      </main>
    </div>
  );
}
