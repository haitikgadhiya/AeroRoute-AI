
import { useState } from "react";
import { Play, Pause, RotateCcw, Wind } from "lucide-react";
import { missionPresets } from "../data/missionPresets";

const F = ({ label, v, set, step = 1, min, max }) => (
  <label className="f">
    <span>{label}</span>
    <input
      type="number"
      value={v}
      step={step}
      min={min}
      max={max}
      onChange={(e) => set(Number(e.target.value))}
    />
  </label>
);

export function MissionConfig({
  drone,
  setDrone,
  pickup,
  setPickup,
  delivery,
  setDelivery,
  bounds,
  wind,
  setWind,
  setNsga,
  onPresetChange,
}) {
  const [scenario, setScenario] = useState("urban");

  const applyScenario = (key) => {
    setScenario(key);

    if (key === "custom") {
      onPresetChange?.("custom");
      return;
    }

    const p = missionPresets[key];

    setPickup([...p.pickup]);
    setDelivery([...p.delivery]);
    setDrone({ ...p.drone });
    setWind({ ...p.wind });
    setNsga({ ...p.nsga });

    onPresetChange?.(key);
  };

  const d = (key) => (value) =>
    setDrone((prev) => ({ ...prev, [key]: value }));

  const w = (key) => (value) =>
    setWind((prev) => ({ ...prev, [key]: value }));

  return (
    <section className="panel">
      <h3>Mission configuration</h3>

      <label className="f">
        <span>Choose a scenario</span>
        <select
          value={scenario}
          onChange={(e) => applyScenario(e.target.value)}
        >
          {Object.entries(missionPresets).map(([key, p]) => (
            <option key={key} value={key}>
              {p.label}
            </option>
          ))}
          <option value="custom">4. Custom Mission</option>
        </select>
      </label>

      <p className="note">
        {scenario === "custom"
          ? "Custom mode: edit the mission parameters below."
          : "Preset loaded. You can also adjust any value below."}
      </p>

      <h4>Pickup and delivery coordinates (metres)</h4>
      <div className="grid2">
        <F label="Pickup E" v={pickup[0]}
          min={-bounds} max={bounds}
          set={(v) => setPickup([v, pickup[1]])} />

        <F label="Pickup N" v={pickup[1]}
          min={-bounds} max={bounds}
          set={(v) => setPickup([pickup[0], v])} />

        <F label="Delivery E" v={delivery[0]}
          min={-bounds} max={bounds}
          set={(v) => setDelivery([v, delivery[1]])} />

        <F label="Delivery N" v={delivery[1]}
          min={-bounds} max={bounds}
          set={(v) => setDelivery([delivery[0], v])} />
      </div>

      <h4>Drone parameters</h4>
      <div className="grid2">
        <F label="Drone mass (kg)" v={drone.mass_kg}
          step={0.1} min={0.1} max={100} set={d("mass_kg")} />

        <F label="Payload (kg)" v={drone.payload_kg}
          step={0.1} min={0} max={100} set={d("payload_kg")} />

        <F label="Battery (Wh)" v={drone.battery_wh}
          min={1} max={100000} set={d("battery_wh")} />

        <F label="Reserve fraction" v={drone.reserve_frac}
          step={0.05} min={0} max={0.9} set={d("reserve_frac")} />

        <F label="Cruise speed (m/s)" v={drone.cruise_speed_ms}
          step={0.5} min={1} max={100} set={d("cruise_speed_ms")} />

        <F label="Max altitude (m)" v={drone.max_altitude_m}
          min={10} max={120} set={d("max_altitude_m")} />

        <F label="Safety clearance (m)" v={drone.safety_clearance_m}
          step={0.5} min={0} max={1000} set={d("safety_clearance_m")} />
      </div>

      <h4>Weather parameters</h4>
      <div className="grid2">
        <F label="Wind speed (m/s)" v={wind.speed}
          min={0} max={30} step={0.1} set={w("speed")} />

        <F label="Wind FROM (degrees)" v={wind.from_deg}
          min={0} max={359} set={w("from_deg")} />

        <F label="Turbulence (0–1)" v={wind.turbulence}
          min={0} max={1} step={0.1} set={w("turbulence")} />

      </div>
    </section>
  );
}

export function WeatherControls({ wind, onSynthetic }) {
  return (
    <section className="panel">
      <h3><Wind size={14} /> Weather simulation</h3>
      <p className="note">Wind is specified as the meteorological direction it comes from. Current: {wind.speed} m/s from {wind.from_deg}°.</p>
      <button className="btn" onClick={onSynthetic}>Simulate changing wind</button>
    </section>
  );
}

export function SimControls({ ready, playing, setPlaying, onReset, onStep, speed, setSpeed, camMode, setCamMode, onResetCam }) {
  return (
    <section className="panel row">
      <button className="btn" disabled={!ready} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={14} /> : <Play size={14} />} {playing ? "Pause" : "Play"}
      </button>
      <button className="btn" disabled={!ready} onClick={onStep}>Step</button>
      <button className="btn" disabled={!ready} onClick={onReset}><RotateCcw size={14} /> Reset</button>
      <label className="f">Speed <input type="number" min="0.25" max="8" step="0.25" value={speed} onChange={(e) => setSpeed(Math.min(8, Math.max(0.25, Number(e.target.value))))} /></label>
      <label className="f">Camera <select value={camMode} onChange={(e) => setCamMode(e.target.value)}><option value="overview">Overview</option><option value="follow">Follow drone</option></select></label>
      <button className="btn" onClick={onResetCam}>Reset camera</button>
    </section>
  );
}
