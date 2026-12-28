# AeroRoute AI

AeroRoute AI is a local simulator for comparing drone delivery routes in a synthetic city. Students and researchers can investigate how payload, wind and battery reserve affect the trade-off between energy, travel time and obstacle clearance. Use it for coursework, algorithm comparisons and delivery scenario experiments.

**Simulation only. Never use these estimates for real flight planning or hardware control.**

## Run locally

Use Python 3.14, Node.js 24 with npm, and a WebGL-capable browser. Start both terminals in the repository root. The commands below use Windows PowerShell.

**Terminal 1 · API**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

**Terminal 2 · dashboard**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

Open the [dashboard](http://127.0.0.1:5173), [API status](http://127.0.0.1:8001/api/health) or [Swagger UI](http://127.0.0.1:8001/docs). On subsequent runs skip environment creation and installation. There is no database, migration, account, cloud service or API key to provision.

<details>
<summary>Getting the source, macOS/Linux setup and configuration</summary>

If you already have an extracted copy, open the directory containing both application folders. For a Git checkout replace the quoted placeholder with your repository URL. This distribution has no configured remote.

```sh
git clone "<repository-url>" AeroRoute-AI
cd AeroRoute-AI
```

On macOS/Linux run the following from the project root with Python 3.14 available as python3.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

In another terminal run `cd frontend && npm ci && npm run dev -- --host 127.0.0.1`.

The backend template documents that no variables are required. Vite reads `frontend/.env` at startup. To change the public API origin, copy `frontend/.env.example` to that path if absent and edit `VITE_API_BASE_URL` (default `http://127.0.0.1:8001`). Never put secrets in Vite variables. Restart dev or rebuild preview after changes. CORS allows localhost and 127.0.0.1 on ports 5173 and 4173. Keep both services local. The API has no authentication, quotas or durable job queue.

</details>

## Using the simulator

1. Choose Urban Delivery, Long-Range Delivery, High-Wind Delivery or Custom. Edit pickup and delivery in metres east and north within ±250 m. Heights are measured upwards. The synthetic grid has 49 estimated buildings and one restricted volume.
2. Adjust mass, payload, reserve, speed, altitude, clearance and wind. Direction means where wind comes **from**. Wind is uniform for each evaluation.
3. Choose population, generations, intermediate waypoints and seed. Click **Optimize**. For a quick check try three generations. The API evaluates candidate routes and a climb–cruise–descend reference. A reference can fail the same constraints as other candidates.
4. Compare energy, time and clearance in the chart. Weights rank feasible candidates after normalization. The list includes feasible final population members and may include the baseline. Some candidates may be dominated. Changing weights updates the balanced choice locally. The full job download retains the original server selection.
5. Play, pause, step, reset or follow the drone. Playback interpolates by distance with three-second holds at each end. Live battery is an interpolation. The model estimates segment energy using induced power, drag and climb, without battery sag or gust dynamics.
6. Use **Simulate changing wind** for a seeded change controlled by turbulence. Review the current route's evaluation, then **Replan** to compare with the previous route. Export the selected route, metrics CSV, mission summary or complete job JSON.

## Technology

| Area | Implementation |
|---|---|
| Frontend | JavaScript, JSX, React 18, CSS, Vite 7, Three.js, React Three Fiber, Drei, Recharts, Lucide |
| Backend | Python, FastAPI, Pydantic, Uvicorn, thread pool |
| Optimization | pymoo NSGA-II evolutionary search, NumPy, SciPy, Shapely geometry, pyproj projection utility |
| API | Axios, HTTP JSON, OpenAPI |
| Storage | Process memory and local JSON files |
| Development | npm, pip, pytest, HTTPX2, ESLint, Node test runner, Playwright Core with Chrome |

No trained model or external inference provider is involved.

## Architecture

```mermaid
flowchart LR
  UI[React dashboard] --> Scene[Three.js city and playback]
  UI --> Charts[Recharts and downloads]
  UI <-->|Axios JSON| API[FastAPI]
  API --> Memory[Environment and job dictionaries]
  API --> Pool[Four worker threads]
  Pool --> Solver[NSGA-II and baseline]
  Solver --> Model[Energy and collision checks]
  API -->|Evaluate points| Model
  Pool --> Memory
  Pool --> Files[Result JSON files]
```

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant W as Worker
  B->>A: Load synthetic environment
  A-->>B: Environment ID and geometry
  B->>A: Submit mission with ID
  A->>W: Queue search
  A-->>B: 202 and job ID
  loop Until done or failed
    B->>A: Poll status
    A-->>B: State and progress
  end
  opt Successful job
    W->>W: Save JSON and mark done
    B->>A: Fetch result
    A-->>B: Routes, baseline and stats
    B->>A: Evaluate selected points with new wind
    A-->>B: Metrics and constraint reasons
  end
```

### Data lifetime

One environment ID identifies geometry and internal Shapely obstacles. Multiple missions can reference it. Each job ID maps to state, progress, error and result. A completed result contains route points and metrics, a baseline, selection and search counts. A temporary file is atomically renamed to `backend/output/<job_id>.json`. Restarting clears both dictionaries. Saved files remain on disk and are not reloaded. Use one Uvicorn process so polling reaches the same memory.

## HTTP API

Send JSON bodies with `Content-Type: application/json`. All successful requests return 200 except submission (202). See [OpenAPI](http://127.0.0.1:8001/openapi.json) for defaults and limits.

| Method | Path | Required input | Response |
|---|---|---|---|
| GET | / | None | Service name, status and discovery links |
| GET | /api/health | None | `{"status":"ok"}` |
| POST | /api/environment/load | `{"demo":true}` or `{}` | environment_id, bounds, buildings, zones, defaults |
| POST | /api/route/optimize | environment_id, start, goal | `{"job_id":"<uuid>"}` |
| GET | /api/optimization/status/{job_id} | Job ID in path | state, progress (0–1), optional error |
| GET | /api/optimization/result/{job_id} | Job ID in path | selected_route, routes, baseline, stats, reason and output metadata |
| POST | /api/route/evaluate | environment_id, points (2–500 triples) | metrics with energy_wh, time_s, distance_m, clearance_m, feasible and reasons |

Start and goal accept [east, north] or [east, north, altitude]. Omitted altitude defaults to zero. Evaluation requires triples. Both operations accept optional drone and wind objects. Optimization also accepts nsga and weights. Omitted weights default to equal shares. When specifying a subset, missing objectives receive zero weight.

<details>
<summary>Run a complete API example in PowerShell</summary>

```powershell
$api = "http://127.0.0.1:8001/api"
$city = Invoke-RestMethod "$api/environment/load" -Method Post -ContentType application/json -Body '{"demo":true}'
$mission = @{
    environment_id = $city.environment_id
    start = @(-175,-35)
    goal = @(175,35)
    drone = @{mass_kg=2; payload_kg=0.5; battery_wh=80; reserve_frac=0.2; cruise_speed_ms=8; max_altitude_m=120; safety_clearance_m=5}
    wind = @{speed=3; from_deg=180}
    nsga = @{pop_size=8; n_gen=1; n_waypoints=2; seed=7}
    weights = @{energy=0.4; time=0.3; safety=0.3}
}
$job = Invoke-RestMethod "$api/route/optimize" -Method Post -ContentType application/json -Body ($mission | ConvertTo-Json -Depth 6)
do {
    Start-Sleep -Seconds 1
    $status = Invoke-RestMethod "$api/optimization/status/$($job.job_id)"
} while ($status.state -in "queued","running")
if ($status.state -eq "failed") { throw $status.error }
$result = Invoke-RestMethod "$api/optimization/result/$($job.job_id)"
if (!$result.selected_route) { throw $result.reason }
$check = @{environment_id=$city.environment_id; points=$result.selected_route.points; drone=$mission.drone; wind=$mission.wind}
Invoke-RestMethod "$api/route/evaluate" -Method Post -ContentType application/json -Body ($check | ConvertTo-Json -Depth 6)
```

A finished job reports `{"state":"done","progress":1.0}`. It can still have zero feasible routes. Inspect the reason and baseline metrics. A non-demo environment returns 400, missing IDs 404, premature result requests 409, invalid fields 422 and failed job results 500.

</details>

## Source layout

Generated dependencies, caches, local settings and build artifacts are omitted. Python packages include `__init__.py` markers.

```text
.
├── README.md
├── .gitignore
├── backend/
│   ├── .env.example, .gitignore, requirements.txt
│   ├── output/                         generated job JSON
│   └── app/
│       ├── main.py                     API, city generator and worker lifecycle
│       ├── optimization/
│       │   ├── nsga2_optimizer.py      search and ranking
│       │   ├── objectives.py           constraints and aggregate costs
│       │   └── path_planner.py         baseline
│       ├── simulation/
│       │   ├── collision.py, drone.py, energy.py
│       │   └── environment.py, weather.py
│       └── tests/test_api.py, test_core.py
├── frontend/
│   ├── .env.example, .gitignore, index.html
│   ├── package.json, package-lock.json, vite.config.js, eslint.config.js
│   ├── tests/browser.js, sim.test.js
│   └── src/
│       ├── main.jsx, App.jsx           entry and mission state
│       ├── api/client.js               HTTP calls and result checks
│       ├── components/
│       │   ├── BuildingLayer.jsx, CityScene.jsx, DroneModel.jsx
│       │   ├── RouteVisualization.jsx, WeatherLayer.jsx
│       │   └── MetricsDashboard.jsx, MissionControls.jsx, OptimizationPanel.jsx
│       ├── data/missionPresets.js
│       ├── hooks/useClock.js, useOptimizationJob.js
│       ├── styles/app.css
│       └── utils/demoCity.js, geo.js, sim.js
└── docs/screenshots/
```

## Verification

- In the activated backend run `python -m pip check` and `python -m pytest app/tests -q`.
- In frontend run `npm run lint`, `npm test`, `npm audit` and `npm run build`. Use `npm run preview -- --host 127.0.0.1` for [production preview](http://127.0.0.1:4173).
- With both development servers running and Google Chrome installed, run `npm run smoke` from frontend. This creates real jobs, checks JSON download, changes wind, replans, checks mobile width and refreshes the screenshots.

## Troubleshooting

| Symptom | Action |
|---|---|
| PowerShell blocks activation | Use ` .\.venv\Scripts\python.exe` in place of python in backend commands and npm.cmd in frontend. |
| Missing package or native wheel | Check Python 3.14 and the selected interpreter. Use the project .venv and reinstall requirements. Use npm ci for frontend lockfile mismatches after restoring matching manifests. |
| Offline banner or expired IDs | Check health, API origin and ports. Reload the page after a restart. The local preview cannot optimize. |
| No feasible route | Check endpoints, clearance, altitude and battery. The model rejects wind above 12 m/s and required airspeed above 15 m/s. |
| Blank city or slow first load | Enable WebGL and hardware acceleration. The 3D and chart dependencies produce a large initial bundle. |
| Failed output save | Check API logs and write permission for backend/output. No database connection is involved. |

## Future improvements

Bound in-memory job retention, add cancellation and queue limits, split visualization bundles, and validate estimates against independent simulation datasets. Add access controls before any shared deployment.

## Screenshots

Captured from the local application in Chrome. The results run uses three generations.

| Mission dashboard | Optimized routes and analytics |
|---|---|
| ![Mission dashboard](docs/screenshots/dashboard.png) | ![Optimization result](docs/screenshots/results.png) |

