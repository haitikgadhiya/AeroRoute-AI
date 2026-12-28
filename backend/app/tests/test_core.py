import numpy as np, math
from shapely.geometry import box
from app.simulation.environment import LocalProjection
from app.simulation.weather import wind_vector
from app.simulation.energy import hover_power, segment_cost
from app.simulation.drone import DroneParams
from app.simulation.collision import Obstacles
from app.optimization.objectives import Context, evaluate_route
from app.optimization.path_planner import baseline_route
from app.optimization.nsga2_optimizer import optimize, select

def ctx(wind=(0, 0), payload=0.5, battery=80.0):
    obs = Obstacles([(box(-20, -20, 20, 20), 40.0, False)])
    return Context(obs, DroneParams(payload_kg=payload, battery_wh=battery), np.array(wind, float),
                   np.array([-100, 0, 0.0]), np.array([100, 0, 0.0]))

def test_projection_roundtrip_and_scale():
    p = LocalProjection(72.5714, 23.0225)       # Ahmedabad
    x, y = p.to_local(72.5714, 23.0225 + 0.01)
    assert abs(x) < 40 and 1100 < y < 1120   # UTM grid convergence offsets x slightly
    lon, lat = p.to_geo(*p.to_local(72.58, 23.03))
    assert abs(lon - 72.58) < 1e-8 and abs(lat - 23.03) < 1e-8

def test_wind_from_convention():
    assert np.allclose(wind_vector(5, 0), [0, -5], atol=1e-9)     # from north -> blows south
    assert np.allclose(wind_vector(5, 90), [-5, 0], atol=1e-9)    # from east -> blows west

def test_energy_units_and_wind_effect():
    d = DroneParams()
    assert 100 < hover_power(d) < 600
    a, b = (0, 0, 50), (80, 0, 50)
    calm = segment_cost(a, b, (0, 0), d)
    head = segment_cost(a, b, wind_vector(5, 90), d)    # headwind (wind from east, flying east)
    assert calm["time_s"] == head["time_s"] == 10.0
    assert head["energy_wh"] != calm["energy_wh"]
    assert not segment_cost(a, b, (20, 0), d)["feasible"]
    assert segment_cost(a, (80, 0, 150), (0, 0), d)["time_s"] >= 100 / d.climb_rate_ms

def test_heavier_payload_costs_more():
    d1, d2 = DroneParams(payload_kg=0.2), DroneParams(payload_kg=1.5)
    s = segment_cost((0, 0, 50), (80, 0, 50), (0, 0), d1)["energy_wh"]
    assert segment_cost((0, 0, 50), (80, 0, 50), (0, 0), d2)["energy_wh"] > s

def test_collision_segment_checks():
    o = Obstacles([(box(-20, -20, 20, 20), 40.0, False)])
    assert o.segment_collides((-100, 0, 10), (100, 0, 10), 5)         # through building
    assert not o.segment_collides((-100, 0, 60), (100, 0, 60), 5)     # over (40+5 < 60)
    assert o.segment_collides((-100, 0, 0), (100, 0, 60), 5)          # climbing: low at entry
    assert o.segment_collides((-100, 30, 10), (100, 30, 10), 15)      # inside buffer margin
    assert not o.segment_collides((-100, 60, 10), (100, 60, 10), 5)   # beside

def test_baseline_feasible_and_straight_line_rejected():
    c = ctx()
    pts, ev = baseline_route(c)
    assert ev.feasible and ev.clearance_m >= 5
    assert not evaluate_route(np.array([c.start, c.goal]), c).feasible

def test_route_constraints_battery_altitude():
    assert not baseline_route(ctx(battery=2.0))[1].feasible
    c = ctx(); c.drone.max_altitude_m = 30
    assert "altitude limit" in baseline_route(c)[1].reasons

def test_objectives_nsga2_feasible_and_seeded():
    c = ctx()
    r1 = optimize(c, n_waypoints=3, pop_size=24, n_gen=8, seed=7)
    r2 = optimize(c, n_waypoints=3, pop_size=24, n_gen=8, seed=7)
    assert r1["feasible"] and all(ev.feasible for _, ev in r1["routes"])
    assert [e.energy_wh for _, e in r1["routes"]] == [e.energy_wh for _, e in r2["routes"]]
    picks = select(r1["routes"])
    assert picks["energy"][1].energy_wh <= picks["time"][1].energy_wh + 1e-9

def test_restricted_volume_and_nonfinite_route():
    from app.optimization.objectives import evaluate_route
    from shapely.geometry import box
    c = ctx()
    c.obstacles = Obstacles([], [(box(-10, -10, 10, 10), 0.0, 100.0)])
    route = np.array([[-20, 0, 20], [20, 0, 20]], dtype=float)
    ev = evaluate_route(route, c)
    assert not ev.feasible
    assert "building or restricted-zone collision" in ev.reasons
    route[1, 2] = np.nan
    try:
        evaluate_route(route, c)
    except ValueError as exc:
        assert "finite" in str(exc)
    else:
        raise AssertionError("non-finite coordinates must be rejected")
