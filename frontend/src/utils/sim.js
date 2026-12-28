export const HOLD = 3; // s spent in PICKUP and DELIVERY
export function prepare(route) {
  const pts = route.points, seg = [];
  let L = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])); seg.push(d); L += d; }
  return { pts, seg, L, T: route.metrics.time_s, energy: route.metrics.energy_wh };
}
export const totalTime = (p) => p.T + 2 * HOLD;
function pointAt(p, s) {
  for (let i = 0; i < p.seg.length; i++) {
    if (s <= p.seg[i] || i === p.seg.length - 1) {
      const a = p.seg[i] ? Math.min(1, s / p.seg[i]) : 1, A = p.pts[i], B = p.pts[i + 1];
      return { pos: A.map((v, k) => v + a * (B[k] - v)), dir: [B[0] - A[0], B[1] - A[1]] };
    }
    s -= p.seg[i];
  }
}
/** State machine sample at simulated time t. Route starts at pickup; FLY_TO_PICKUP is not used (see README). */
export function sample(p, t, capacityWh) {
  let state, f = 0, parcel = true;
  if (t < HOLD) { state = "PICKUP"; parcel = t > HOLD / 2; }
  else if (t < HOLD + p.T) { f = (t - HOLD) / p.T; state = f * p.L < p.seg[0] ? "TAKEOFF" : "FLY_TO_DELIVERY"; }
  else if (t < p.T + 2 * HOLD) { state = "DELIVERY"; f = 1; parcel = false; }
  else { state = "COMPLETED"; f = 1; parcel = false; }
  const { pos, dir } = pointAt(p, f * p.L);
  return { state, pos, heading: Math.atan2(dir[0], dir[1]), parcel, battery: capacityWh - p.energy * f, progress: Math.min(1, t / totalTime(p)) };
}
