"""Route objectives backed by the project's energy and collision models."""
from dataclasses import dataclass
from typing import Any

import numpy as np

from app.simulation.energy import segment_cost


@dataclass
class Context:
    obstacles: Any
    drone: Any
    wind_en: np.ndarray
    start: np.ndarray
    goal: np.ndarray
    bounds_m: float = 250.0

    @property
    def max_altitude(self) -> float:
        return float(self.drone.max_altitude_m)

    @property
    def safety_margin(self) -> float:
        return float(self.drone.safety_clearance_m)


@dataclass
class RouteEval:
    energy_wh: float
    time_s: float
    distance_m: float
    clearance_m: float
    violation: float = 0.0
    feasible: bool = True
    reasons: tuple[str, ...] = ()


def evaluate_route(route: np.ndarray, context: Context) -> RouteEval:
    points = np.asarray(route, dtype=float)
    if points.ndim != 2 or points.shape[1] != 3 or len(points) < 2:
        raise ValueError("Route must contain at least two [east, north, altitude] points")
    if not np.isfinite(points).all():
        raise ValueError("Route coordinates must be finite")

    reasons: list[str] = []
    distances = np.linalg.norm(np.diff(points, axis=0), axis=1)
    distance_m = float(distances.sum())
    energy_wh = 0.0
    time_s = 0.0
    violation = 0.0
    for p0, p1 in zip(points[:-1], points[1:]):
        cost = segment_cost(p0, p1, context.wind_en, context.drone)
        if not cost["feasible"]:
            reasons.append(str(cost["reason"]))
            violation += 1.0
        else:
            energy_wh += float(cost["energy_wh"])
            time_s += float(cost["time_s"])

    low = np.maximum(-points[:, 2], 0.0)
    high = np.maximum(points[:, 2] - context.max_altitude, 0.0)
    altitude_violation = float(np.sum(low + high))
    if altitude_violation:
        reasons.append("altitude limit")
        violation += altitude_violation

    # Endpoints are a hard invariant; interior points are optimized.
    endpoint_error = float(np.linalg.norm(points[0] - context.start) + np.linalg.norm(points[-1] - context.goal))
    if endpoint_error > 1e-6:
        reasons.append("route endpoints do not match mission")
        violation += endpoint_error

    clearance_m = float("inf")
    for p0, p1 in zip(points[:-1], points[1:]):
        if context.obstacles.segment_collides(p0, p1, context.safety_margin):
            reasons.append("building or restricted-zone collision")
            violation += 1.0
        clearance_m = min(clearance_m, context.obstacles.min_clearance(p0, p1))

    # Battery reserve is a mission constraint, not an objective fallback.
    if energy_wh > context.drone.usable_wh:
        reasons.append("insufficient battery after reserve")
        violation += (energy_wh - context.drone.usable_wh) / max(context.drone.usable_wh, 1e-9)

    return RouteEval(
        energy_wh=float(energy_wh), time_s=float(time_s), distance_m=distance_m,
        clearance_m=float(clearance_m), violation=float(violation),
        feasible=violation <= 1e-9, reasons=tuple(dict.fromkeys(reasons)),
    )
