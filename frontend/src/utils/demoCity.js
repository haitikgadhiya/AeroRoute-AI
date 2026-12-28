import { rng } from "./geo";
/** SYNTHETIC local preview city (all heights estimated). Used only when the backend is offline; cannot be optimized. */
export function demoEnvironment() {
  const r = rng(42), buildings = []; let id = 0;
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const x = -210 + 70 * i, y = -210 + 70 * j, h = 15 + Math.round(r() * 55);
    buildings.push({ id: id++, height: h, height_estimated: true, footprint: [[x - 20, y - 20], [x + 20, y - 20], [x + 20, y + 20], [x - 20, y + 20]] });
  }
  return { environment_id: null, source: "Local synthetic preview (NOT real data)", retrieved_at: new Date().toISOString(),
    crs: "local metres (E,N)", is_synthetic: true, buildings,
    zones: [{ id: "z1", footprint: [[-20, 70], [20, 70], [20, 110], [-20, 110]], z_min: 0, z_max: 120 }], bounds: 250,
    default_pickup: [-175, -35], default_delivery: [175, 35] };
}
