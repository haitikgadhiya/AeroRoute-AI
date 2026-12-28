
from __future__ import annotations

import logging
import math
import uuid
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, field_validator
from shapely.geometry import box

from app.optimization.nsga2_optimizer import optimize, select
from app.optimization.objectives import Context, RouteEval, evaluate_route
from app.optimization.path_planner import baseline_route
from app.simulation.collision import Obstacles
from app.simulation.drone import DroneParams
from app.simulation.weather import wind_vector


app = FastAPI(
    title="AeroRoute AI API",
    description=(
        "Multi-objective drone delivery route optimization using NSGA-II. "
        "Simulation and research use only; not for real flight planning."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def readable_validation_error(_request: Request, exc: RequestValidationError):
    # Pydantic may include NaN/Infinity as `input`; these are not JSON values.
    # Return only stable, JSON-safe details instead of causing a second 500.
    errors = [
        {"loc": list(error.get("loc", ())), "msg": error.get("msg", "Invalid value"), "type": error.get("type", "value_error")}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": errors})

# In-memory storage: jobs and environments are lost when the API restarts.
environments: dict[str, dict[str, Any]] = {}
jobs: dict[str, dict[str, Any]] = {}
job_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="aeroroute-job")
OUTPUT_DIR = Path(__file__).resolve().parents[1] / "output"


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class DroneInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mass_kg: float = Field(default=2.0, gt=0, le=100)
    payload_kg: float = Field(default=0.5, ge=0, le=100)
    battery_wh: float = Field(default=80.0, gt=0, le=100_000)
    reserve_frac: float = Field(default=0.2, ge=0, lt=1)
    cruise_speed_ms: float = Field(default=8.0, gt=0, le=100)
    max_altitude_m: float = Field(default=120.0, gt=0, le=10_000)
    safety_clearance_m: float = Field(default=5.0, ge=0, le=1_000)


class WindInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    speed: float = Field(default=0.0, ge=0, le=100)
    from_deg: float = Field(default=0.0, ge=0, lt=360)


class NsgaInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    pop_size: int = Field(default=40, ge=8, le=200)
    n_gen: int = Field(default=30, ge=1, le=200)
    n_waypoints: int = Field(default=4, ge=1, le=10)
    seed: int = Field(default=1, ge=0, le=2_147_483_647)


class EnvironmentLoad(BaseModel):
    model_config = ConfigDict(extra="forbid")

    demo: bool = True


class OptimizeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    environment_id: str = Field(min_length=1)
    start: list[float] = Field(min_length=2, max_length=3)
    goal: list[float] = Field(min_length=2, max_length=3)
    drone: DroneInput = Field(default_factory=DroneInput)
    wind: WindInput = Field(default_factory=WindInput)
    nsga: NsgaInput = Field(default_factory=NsgaInput)
    weights: dict[str, float] = Field(
        default_factory=lambda: {
            "energy": 1 / 3,
            "time": 1 / 3,
            "safety": 1 / 3,
        }
    )

    @field_validator("start", "goal")
    @classmethod
    def coordinates_must_be_finite(cls, value: list[float]) -> list[float]:
        if not all(math.isfinite(float(v)) for v in value):
            raise ValueError("Coordinates must contain finite numbers")
        return value

    @field_validator("weights")
    @classmethod
    def validate_weights(cls, value: dict[str, float]) -> dict[str, float]:
        allowed = {"energy", "time", "safety"}

        if set(value) - allowed:
            raise ValueError("Weights may only contain energy, time and safety")

        for name, weight in value.items():
            if not math.isfinite(weight) or weight < 0:
                raise ValueError(f"Weight '{name}' must be finite and non-negative")

        if not math.isfinite(sum(value.values())) or sum(value.values()) <= 0:
            raise ValueError("At least one optimization weight must be positive")

        return value


class EvaluateInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    environment_id: str = Field(min_length=1)
    points: list[list[float]] = Field(min_length=2, max_length=500)
    drone: DroneInput = Field(default_factory=DroneInput)
    wind: WindInput = Field(default_factory=WindInput)

    @field_validator("points")
    @classmethod
    def validate_points(cls, value: list[list[float]]) -> list[list[float]]:
        for i, point in enumerate(value):
            if len(point) != 3:
                raise ValueError(
                    f"points[{i}] must contain [east, north, altitude]"
                )
            if not all(math.isfinite(float(v)) for v in point):
                raise ValueError(f"points[{i}] must contain finite numbers")
        return value


# ---------------------------------------------------------------------------
# Environment
# ---------------------------------------------------------------------------

def _synthetic_environment() -> dict[str, Any]:
    buildings = []
    polygons = []

    for row in range(7):
        for col in range(7):
            x = -210 + 70 * col
            y = -210 + 70 * row

            height = float(
                15 + (
                    row * 17 + col * 31 + row * col * 7
                ) % 56
            )

            footprint = box(
                x - 20,
                y - 20,
                x + 20,
                y + 20,
            )

            buildings.append({
                "id": f"building-{row}-{col}",
                "height": height,
                "height_estimated": True,
                "footprint": [
                    [x - 20, y - 20],
                    [x + 20, y - 20],
                    [x + 20, y + 20],
                    [x - 20, y + 20],
                ],
            })

            polygons.append((footprint, height, True))

    zone_polygon = box(-20, 70, 20, 110)
    zones = [(zone_polygon, 0.0, 120.0)]

    environment_id = str(uuid.uuid4())

    env = {
        "environment_id": environment_id,
        "source": "Synthetic demo city (not real data)",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "crs": "local metres (E,N)",
        "is_synthetic": True,
        "bounds": 250,
        "buildings": buildings,
        "zones": [{
            "id": "restricted-demo-zone",
            "footprint": [
                [-20, 70],
                [20, 70],
                [20, 110],
                [-20, 110],
            ],
            "z_min": 0.0,
            "z_max": 120.0,
        }],
        "default_pickup": [-175, -35],
        "default_delivery": [175, 35],
        "obstacles": Obstacles(polygons, zones),
    }

    environments[environment_id] = env
    return env


def _env_by_id(environment_id: str) -> dict[str, Any]:
    env = environments.get(environment_id)

    if env is None:
        raise HTTPException(
            status_code=404,
            detail="Environment not found. Load the environment again.",
        )

    return env


def _public_environment(env: dict[str, Any]) -> dict[str, Any]:
    """Do not expose internal Shapely objects to JSON serialization."""
    return {
        key: value
        for key, value in env.items()
        if key != "obstacles"
    }


# ---------------------------------------------------------------------------
# Validation and conversion
# ---------------------------------------------------------------------------

def _validate_coordinate(
    point: list[float],
    label: str,
    env: dict[str, Any],
    max_altitude_m: float,
    *,
    enforce_altitude: bool = True,
) -> np.ndarray:
    p = np.asarray(point, dtype=float)

    if p.shape not in ((2,), (3,)) or not np.isfinite(p).all():
        raise HTTPException(
            status_code=422,
            detail=(
                f"{label} must be [east, north] or "
                "[east, north, altitude] with finite values"
            ),
        )

    bounds = float(env["bounds"])

    if abs(p[0]) > bounds or abs(p[1]) > bounds:
        raise HTTPException(
            status_code=422,
            detail=f"{label} is outside the environment bounds (+/-{bounds} m)",
        )

    altitude = float(p[2]) if len(p) == 3 else 0.0

    if enforce_altitude and not 0 <= altitude <= max_altitude_m:
        raise HTTPException(
            status_code=422,
            detail=(
                f"{label} altitude must be between "
                f"0 and {max_altitude_m} metres"
            ),
        )

    return np.array([p[0], p[1], altitude], dtype=float)


def _drone(params: DroneInput) -> DroneParams:
    return DroneParams(
        mass_kg=params.mass_kg,
        payload_kg=params.payload_kg,
        battery_wh=params.battery_wh,
        reserve_frac=params.reserve_frac,
        cruise_speed_ms=params.cruise_speed_ms,
        max_altitude_m=params.max_altitude_m,
        safety_clearance_m=params.safety_clearance_m,
    )


def _context(
    env: dict[str, Any],
    start: list[float],
    goal: list[float],
    drone: DroneInput,
    wind: WindInput,
) -> Context:
    start_xyz = _validate_coordinate(
        start,
        "start",
        env,
        drone.max_altitude_m,
    )
    goal_xyz = _validate_coordinate(
        goal,
        "goal",
        env,
        drone.max_altitude_m,
    )

    return Context(
        obstacles=env["obstacles"],
        drone=_drone(drone),
        wind_en=wind_vector(wind.speed, wind.from_deg),
        start=start_xyz,
        goal=goal_xyz,
        bounds_m=float(env["bounds"]),
    )


# ---------------------------------------------------------------------------
# Result serialization
# ---------------------------------------------------------------------------

def _metrics(evaluation: RouteEval) -> dict[str, Any]:
    energy = float(evaluation.energy_wh)
    time_s = float(evaluation.time_s)
    clearance = float(evaluation.clearance_m)
    distance = float(evaluation.distance_m)

    return {
        "energy_wh": energy if math.isfinite(energy) else 1e12,
        "time_s": time_s if math.isfinite(time_s) else 1e12,
        "clearance_m": clearance if math.isfinite(clearance) else 0.0,
        "distance_m": distance if math.isfinite(distance) else 1e12,
        "feasible": bool(evaluation.feasible),
        "reasons": list(evaluation.reasons),
    }


def _route(points: np.ndarray, evaluation: RouteEval) -> dict[str, Any]:
    return {
        "points": np.asarray(points, dtype=float).tolist(),
        "metrics": _metrics(evaluation),
    }


# ---------------------------------------------------------------------------
# API endpoints
# ---------------------------------------------------------------------------

@app.get("/")
def root() -> dict[str, str]:
    return {
        "name": "AeroRoute AI API",
        "status": "running",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/environment/load")
def load_environment(request: EnvironmentLoad) -> dict[str, Any]:
    if not request.demo:
        raise HTTPException(
            status_code=400,
            detail="Only the synthetic demo environment is currently available",
        )

    env = _synthetic_environment()
    return _public_environment(env)


# ---------------------------------------------------------------------------
# Optimization
# ---------------------------------------------------------------------------

def _run_optimization(
    request: OptimizeInput,
    env: dict[str, Any],
) -> dict[str, Any]:
    ctx = _context(
        env,
        request.start,
        request.goal,
        request.drone,
        request.wind,
    )

    if np.linalg.norm(ctx.goal[:2] - ctx.start[:2]) < 1e-6:
        raise HTTPException(
            status_code=422,
            detail="Pickup and delivery must have different horizontal coordinates",
        )

    result = optimize(
        ctx,
        n_waypoints=request.nsga.n_waypoints,
        pop_size=request.nsga.pop_size,
        n_gen=request.nsga.n_gen,
        seed=request.nsga.seed,
    )

    baseline_points, baseline_eval = baseline_route(ctx)

    routes = [
        _route(points, evaluation)
        for points, evaluation in result["routes"]
        if evaluation.feasible
    ]

    baseline = _route(baseline_points, baseline_eval)
    selected = None
    if baseline_eval.feasible and not any(
        route["points"] == baseline["points"] for route in routes
    ):
        routes.append(baseline)
    candidate_pairs = list(result["routes"])
    if baseline_eval.feasible and not any(
        points.shape == baseline_points.shape
        and np.allclose(points, baseline_points)
        for points, _evaluation in candidate_pairs
    ):
        candidate_pairs.append((baseline_points, baseline_eval))

    if candidate_pairs:
        weights = (
            request.weights.get("energy", 0),
            request.weights.get("time", 0),
            request.weights.get("safety", 0),
        )

        best = select(candidate_pairs, weights)
        selected = _route(*best["balanced"])

        if not any(route["points"] == selected["points"] for route in routes):
            routes.append(selected)

    return {
        "selected_route": selected,
        "routes": routes,
        "baseline": baseline,
        "stats": {
            "evaluated": int(result["evaluated"]),
            "rejected": int(result["rejected"]),
        },
        "reason": "" if routes else result["reason"],
    }


def _process_job(
    job_id: str,
    request: OptimizeInput,
    env: dict[str, Any],
) -> None:
    jobs[job_id].update(
        state="running",
        progress=0.1,
    )

    try:
        result = _run_optimization(request, env)
        result["job_id"] = job_id
        result["status"] = "completed"
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        output_file = OUTPUT_DIR / f"{job_id}.json"
        result["output_file"] = output_file.relative_to(OUTPUT_DIR.parent).as_posix()
        temp_file = output_file.with_suffix(".json.tmp")
        temp_file.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8")
        temp_file.replace(output_file)

        jobs[job_id].update(
            state="done",
            progress=1.0,
            result=result,
        )

    except HTTPException as exc:
        jobs[job_id].update(
            state="failed",
            progress=1.0,
            error=str(exc.detail),
        )

    except Exception:
        logging.exception("Optimization failed for job %s", job_id)
        jobs[job_id].update(
            state="failed",
            progress=1.0,
            error="Optimization failed. Check the API logs.",
        )


@app.post("/api/route/optimize", status_code=202)
async def start_optimization(request: OptimizeInput) -> dict[str, str]:
    env = _env_by_id(request.environment_id)

    # Validate coordinates before accepting the asynchronous job.
    start = _validate_coordinate(
        request.start,
        "start",
        env,
        request.drone.max_altitude_m,
    )
    goal = _validate_coordinate(
        request.goal,
        "goal",
        env,
        request.drone.max_altitude_m,
    )

    if np.linalg.norm(goal[:2] - start[:2]) < 1e-6:
        raise HTTPException(
            status_code=422,
            detail="Pickup and delivery must have different horizontal coordinates",
        )

    job_id = str(uuid.uuid4())

    jobs[job_id] = {
        "state": "queued",
        "progress": 0.0,
        "result": None,
        "error": None,
    }

    job_executor.submit(_process_job, job_id, request, env)

    return {"job_id": job_id}


@app.get("/api/optimization/status/{job_id}")
def optimization_status(job_id: str) -> dict[str, Any]:
    job = jobs.get(job_id)

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Optimization job not found",
        )

    response = {
        "state": job["state"],
        "progress": job["progress"],
    }

    if job.get("error"):
        response["error"] = job["error"]

    return response


@app.get("/api/optimization/result/{job_id}")
def optimization_result(job_id: str) -> dict[str, Any]:
    job = jobs.get(job_id)

    if job is None:
        raise HTTPException(
            status_code=404,
            detail="Optimization job not found",
        )

    if job["state"] == "failed":
        raise HTTPException(
            status_code=500,
            detail=job.get("error") or "Optimization failed",
        )

    if job["state"] != "done":
        raise HTTPException(
            status_code=409,
            detail="Optimization is not complete",
        )

    return job["result"]


# ---------------------------------------------------------------------------
# Route evaluation
# ---------------------------------------------------------------------------

@app.post("/api/route/evaluate")
def evaluate(request: EvaluateInput) -> dict[str, Any]:
    env = _env_by_id(request.environment_id)
    points = np.asarray(request.points, dtype=float)

    if points.ndim != 2 or points.shape[1] != 3 or len(points) < 2:
        raise HTTPException(
            status_code=422,
            detail="points must contain at least two [east, north, altitude] coordinates",
        )

    # Keep bounds validation, but allow altitude violations to be reported
    # by evaluate_route() instead of rejecting the entire request.
    for i, point in enumerate(points):
        _validate_coordinate(
            point.tolist(),
            f"points[{i}]",
            env,
            request.drone.max_altitude_m,
            enforce_altitude=False,
        )

    ctx = Context(
        obstacles=env["obstacles"],
        drone=_drone(request.drone),
        wind_en=wind_vector(request.wind.speed, request.wind.from_deg),
        start=points[0].copy(),
        goal=points[-1].copy(),
        bounds_m=float(env["bounds"]),
    )

    evaluation = evaluate_route(points, ctx)

    return {"metrics": _metrics(evaluation)}
