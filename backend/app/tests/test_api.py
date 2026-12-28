import json
import time
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from app import main as api
from app.main import app
from app.optimization.objectives import evaluate_route


client = TestClient(app)


def environment():
    response = client.post("/api/environment/load", json={"demo": True})
    assert response.status_code == 200
    data = response.json()
    assert data["environment_id"] and data["bounds"] == 250
    assert data["buildings"] and data["zones"]
    return data


def request_for(env, **overrides):
    body = {
        "environment_id": env["environment_id"],
        "start": env["default_pickup"],
        "goal": env["default_delivery"],
        "drone": {"mass_kg": 2, "payload_kg": 0.5, "battery_wh": 80,
                  "reserve_frac": 0.2, "cruise_speed_ms": 8,
                  "max_altitude_m": 120, "safety_clearance_m": 5},
        "wind": {"speed": 0, "from_deg": 180},
        "nsga": {"pop_size": 8, "n_gen": 1, "n_waypoints": 2, "seed": 7},
        "weights": {"energy": 0.4, "time": 0.3, "safety": 0.3},
    }
    body.update(overrides)
    return body


def test_health_and_environment_load():
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/").status_code == 200
    environment()


def test_request_validation_and_unknown_environment():
    env = environment()
    assert client.post("/api/route/optimize", json={}).status_code == 422
    assert client.post("/api/route/optimize", json=request_for(env, environment_id="missing")).status_code == 404
    invalid = request_for(env, start=[float("nan"), 0])
    assert client.post("/api/route/optimize", content=json.dumps(invalid), headers={"content-type": "application/json"}).status_code == 422
    assert client.post("/api/route/optimize", json=request_for(env, start=env["default_pickup"], goal=env["default_pickup"])).status_code == 422
    assert client.post("/api/route/optimize", json=request_for(env, drone={"mass_kg": 0})).status_code == 422
    assert client.post("/api/route/optimize", json=request_for(env, nsga={"pop_size": 2})).status_code == 422
    assert client.post("/api/route/optimize", json=request_for(env, weights={"energy": -1, "time": 1, "safety": 1})).status_code == 422


def test_job_lifecycle_result_and_evaluation():
    env = environment()
    body = request_for(env)
    submitted = client.post("/api/route/optimize", json=body)
    assert submitted.status_code == 202
    job_id = submitted.json()["job_id"]
    state = None
    for _ in range(1800):
        state = client.get(f"/api/optimization/status/{job_id}").json()
        if state["state"] in {"done", "failed"}:
            break
        time.sleep(0.05)
    assert state and state["state"] == "done", state
    result = client.get(f"/api/optimization/result/{job_id}")
    assert result.status_code == 200
    data = result.json()
    assert "routes" in data and "baseline" in data and "stats" in data
    assert data["selected_route"] is not None
    output_path = Path(__file__).resolve().parents[2] / data["output_file"]
    assert output_path.is_file()
    assert json.loads(output_path.read_text())["job_id"] == job_id
    evaluated = client.post("/api/route/evaluate", json={
        "environment_id": env["environment_id"],
        "points": data["selected_route"]["points"],
        "drone": body["drone"], "wind": body["wind"],
    })
    assert evaluated.status_code == 200
    assert evaluated.json()["metrics"]["feasible"] is True
    assert client.get("/api/optimization/status/not-a-job").status_code == 404
    assert client.get("/api/optimization/result/not-a-job").status_code == 404


def test_route_evaluation_rejects_nonfinite_points():
    env = environment()
    payload = {
        "environment_id": env["environment_id"], "points": [[0, 0, 0], [float("inf"), 1, 2]],
    }
    response = client.post("/api/route/evaluate", content=json.dumps(payload), headers={"content-type": "application/json"})
    assert response.status_code == 422


def test_result_selection_accepts_different_candidate_waypoint_counts(monkeypatch):
    env = environment()
    request = api.OptimizeInput.model_validate(request_for(env))
    context = api._context(api.environments[env["environment_id"]], request.start,
                           request.goal, request.drone, request.wind)
    points = [context.start, [context.start[0], context.start[1], 100.0]]
    for fraction in (0.2, 0.4, 0.6, 0.8):
        xy = context.start[:2] + fraction * (context.goal[:2] - context.start[:2])
        points.append([xy[0], xy[1], 100.0])
    points.extend([[context.goal[0], context.goal[1], 100.0], context.goal])
    route = np.asarray(points, dtype=float)  # eight points vs four-point baseline
    evaluation = evaluate_route(route, context)
    assert evaluation.feasible
    monkeypatch.setattr(api, "optimize", lambda *_args, **_kwargs: {
        "routes": [(route, evaluation)], "evaluated": 1, "rejected": 0, "reason": "",
    })
    result = api._run_optimization(request, api.environments[env["environment_id"]])
    assert any(len(candidate["points"]) == 8 for candidate in result["routes"])


def test_preview_cors_and_weight_overflow():
    response = client.options("/api/environment/load", headers={
        "Origin": "http://localhost:4173",
        "Access-Control-Request-Method": "POST",
    })
    assert response.headers["access-control-allow-origin"] == "http://localhost:4173"
    body = request_for(environment(), weights={"energy": 1e308, "time": 1e308})
    assert client.post("/api/route/optimize", json=body).status_code == 422
