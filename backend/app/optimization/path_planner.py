"""Baseline planner: vertical climb -> level cruise above every obstacle -> vertical descent.
Always re-validated with the collision checker; returns reasons when infeasible."""
import numpy as np
from .objectives import Context, evaluate_route

def baseline_route(ctx: Context):
    d = ctx.drone
    hmax = max((b[1] for b in ctx.obstacles.b), default=0.0)
    cruise = hmax + d.safety_clearance_m + 2.0
    s, g = ctx.start, ctx.goal
    pts = np.array([s, [s[0], s[1], cruise], [g[0], g[1], cruise], g], float)
    ev = evaluate_route(pts, ctx)
    return pts, ev
