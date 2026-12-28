
import numpy as np
from pymoo.core.problem import ElementwiseProblem
from pymoo.algorithms.moo.nsga2 import NSGA2
from pymoo.optimize import minimize

from .objectives import Context, evaluate_route
from .path_planner import baseline_route


def decode(x, ctx, n, lateral_m):
    start, goal = ctx.start, ctx.goal
    delta = goal[:2] - start[:2]
    length = np.linalg.norm(delta)

    direction = delta / length if length > 1e-9 else np.array([1.0, 0.0])
    normal = np.array([-direction[1], direction[0]])

    points = [start.copy()]

    for i in range(n):
        t = (i + 1) / (n + 1)
        xy = start[:2] + t * delta + x[2 * i] * normal
        xy = np.clip(xy, -ctx.bounds_m, ctx.bounds_m)
        z = x[2 * i + 1]
        points.append([xy[0], xy[1], z])

    points.append(goal.copy())
    return np.asarray(points, dtype=float)


class RouteProblem(ElementwiseProblem):
    def __init__(self, ctx, n, lateral_m):
        self.ctx = ctx
        self.n = n
        self.lateral_m = lateral_m
        self.evaluated = 0
        self.rejected = 0

        zmax = float(ctx.drone.max_altitude_m)

        # Every waypoint has a lateral offset and an altitude.
        xl = np.tile([-lateral_m, 0.0], n)
        xu = np.tile([lateral_m, zmax], n)

        super().__init__(
            n_var=2 * n,
            n_obj=3,
            n_ieq_constr=1,
            xl=xl,
            xu=xu,
        )

    def _evaluate(self, x, out, *args, **kwargs):
        points = decode(x, self.ctx, self.n, self.lateral_m)
        ev = evaluate_route(points, self.ctx)

        self.evaluated += 1
        if not ev.feasible:
            self.rejected += 1

        # Finite objective values keep the optimizer numerically stable.
        energy = float(ev.energy_wh)
        time = float(ev.time_s)
        clearance = float(ev.clearance_m)

        if not np.isfinite(energy):
            energy = 1e12
        if not np.isfinite(time):
            time = 1e12
        if not np.isfinite(clearance):
            clearance = 0.0

        out["F"] = [energy, time, -clearance]

        # pymoo treats G <= 0 as feasible.
        out["G"] = [max(0.0, float(ev.violation))]


def optimize(
    ctx: Context,
    n_waypoints=4,
    pop_size=40,
    n_gen=30,
    seed=1,
    lateral_m=150.0,
):
    if not 1 <= n_waypoints <= 10:
        raise ValueError("n_waypoints must be between 1 and 10")
    if not 8 <= pop_size <= 200:
        raise ValueError("pop_size must be between 8 and 200")
    if not 1 <= n_gen <= 200:
        raise ValueError("n_gen must be between 1 and 200")
    if lateral_m <= 0:
        raise ValueError("lateral_m must be positive")

    problem = RouteProblem(ctx, n_waypoints, lateral_m)
    rng = np.random.default_rng(seed)

    X0 = rng.uniform(
        problem.xl,
        problem.xu,
        size=(pop_size, problem.n_var),
    )

    # Seed candidates at a height above the tallest building where possible.
    tallest = max((b[1] for b in ctx.obstacles.b), default=0.0)
    safe_height = tallest + ctx.drone.safety_clearance_m + 2.0

    for i in range(min(5, pop_size)):
        z = min(problem.xu[1], safe_height + 5.0 * i)
        X0[i] = np.tile([0.0, z], n_waypoints)

    result = minimize(
        problem,
        NSGA2(
            pop_size=pop_size,
            sampling=X0,
            eliminate_duplicates=True,
        ),
        ("n_gen", n_gen),
        seed=seed,
        verbose=False,
    )

    # Use the final population as a fallback if the reported optimum is empty.
    candidates = []
    if result.X is not None:
        candidates.extend(np.atleast_2d(result.X))

    if result.pop is not None and len(result.pop):
        population_x = result.pop.get("X")
        if population_x is not None:
            candidates.extend(np.atleast_2d(population_x))

    routes = []
    seen = set()

    for x in candidates:
        points = decode(x, ctx, n_waypoints, lateral_m)
        ev = evaluate_route(points, ctx)

        if not ev.feasible:
            continue

        # Avoid duplicate routes caused by overlapping candidate sources.
        key = tuple(np.round(points.ravel(), 4))
        if key in seen:
            continue

        seen.add(key)
        routes.append((points, ev))

    stats = {
        "evaluated": problem.evaluated,
        "rejected": problem.rejected,
    }

    return {
        "feasible": bool(routes),
        "reason": "" if routes else "No feasible route found",
        "routes": routes,
        **stats,
    }


def select(routes, weights=(1 / 3, 1 / 3, 1 / 3)):
    """Select lowest-energy, fastest, safest-clearance and balanced routes."""
    if not routes:
        raise ValueError("Cannot select a route from an empty route list")

    energy = np.array([r[1].energy_wh for r in routes])
    times = np.array([r[1].time_s for r in routes])
    clearance = np.array([r[1].clearance_m for r in routes])

    def normalize(values):
        span = np.ptp(values)
        return (values - values.min()) / span if span > 0 else np.zeros_like(values)

    w = np.asarray(weights, dtype=float)
    if w.shape != (3,) or not np.isfinite(w).all() or np.any(w < 0):
        raise ValueError("weights must be three finite, non-negative numbers")
    if w.sum() <= 0:
        raise ValueError("At least one selection weight must be positive")
    w = w / w.sum()

    score = (
        w[0] * normalize(energy)
        + w[1] * normalize(times)
        + w[2] * (1 - normalize(clearance))
    )

    return {
        "energy": routes[int(energy.argmin())],
        "time": routes[int(times.argmin())],
        "clearance": routes[int(clearance.argmax())],
        "balanced": routes[int(score.argmin())],
    }
