import axios from "axios";
const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8001", timeout: 30000 });
const d = (p) => p.then((r) => r.data);
export const health = () => d(api.get("/api/health"));
export const loadEnvironment = (body) => d(api.post("/api/environment/load", body));
export const evaluateRoute = (body) => d(api.post("/api/route/evaluate", body));
export const startOptimization = (body) => d(api.post("/api/route/optimize", body));
export const optimizationStatus = (id) => d(api.get(`/api/optimization/status/${id}`));
export const optimizationResult = (id) => d(api.get(`/api/optimization/result/${id}`));
export const errMsg = (e) => {
  const detail = e?.response?.data?.detail;
  if (Array.isArray(detail)) return detail.map((x) => `${Array.isArray(x.loc) ? x.loc.join(".") + ": " : ""}${x.msg || "Invalid value"}`).join("; ");
  if (typeof detail === "string") return detail;
  return e?.message || "Unknown error";
};

const okPt = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);
const okRoute = (r) => r && Array.isArray(r.points) && r.points.length >= 2 && r.points.every(okPt) &&
  r.metrics && ["energy_wh", "time_s", "clearance_m", "distance_m"].every((k) => Number.isFinite(r.metrics[k]));
/** Returns an error string or null. A route is rendered only if this returns null. */
export function validateResult(res) {
  if (!res || !Array.isArray(res.routes)) return "Malformed result";
  if (!res.routes.length) return res.reason || "Backend found no feasible route";
  if (!res.routes.every((r) => okRoute(r) && r.metrics.feasible)) return "Result contains invalid or infeasible routes";
  if (res.baseline && !okRoute(res.baseline)) return "Malformed baseline";
  return null;
}
