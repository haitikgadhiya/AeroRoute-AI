// Backend local frame: x=east, y=north, z=up (m). Three.js: x=east, y=up, z=-north.
export const toThree = ([x, y, z]) => [x, z, -y];
/** Meteorological convention: direction is where wind comes FROM (0=N, 90=E). Returns [east, north] m/s. */
export const windVec = (speed, fromDeg) => { const t = (fromDeg * Math.PI) / 180; return [-speed * Math.sin(t), -speed * Math.cos(t)]; };
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export { rng };
/** Seeded synthetic wind change (clearly labelled synthetic in UI). */
export function perturbWind(w, seed, step) {
  const r = rng(seed + step * 101); const k = w.turbulence;
  return { ...w, speed: Math.min(30, Math.max(0, +(w.speed + (r() - 0.5) * 8 * k).toFixed(1))), from_deg: Math.round((w.from_deg + (r() - 0.5) * 90 * k + 360) % 360) % 360 };
}
export const toCSV = (rows) => { const h = Object.keys(rows[0]); return [h.join(","), ...rows.map((r) => h.map((k) => r[k]).join(","))].join("\n"); };
export function download(name, text, type = "application/json") {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}
