<h1 align="center">AeroRoute AI</h1>
<p align="center"><strong>Compare drone delivery routes by energy, flight time and obstacle clearance in a 3D city.</strong></p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white" alt="Python 3.14">
  <img src="https://img.shields.io/badge/FastAPI-0.169-00796B?logo=fastapi&logoColor=white" alt="FastAPI 0.169">
  <img src="https://img.shields.io/badge/React-18-20232A?logo=react" alt="React 18">
  <img src="https://img.shields.io/badge/Three.js-r169-222222?logo=threedotjs" alt="Three.js r169">
  <img src="https://img.shields.io/badge/pymoo-NSGA--II-6545A4" alt="NSGA-II with pymoo">
</p>

<p align="center">
  <a href="https://github.com/haitikgadhiya/AeroRoute-AI">Repository</a> ·
  <a href="#screenshots-and-local-demo">Screenshots</a> ·
  <a href="#installation-and-configuration">Run locally</a> ·
  <a href="#api-reference">API reference</a>
</p>

**Contents**

[Overview](#project-overview) · [Features](#key-features) · [Stack](#technology-stack) · [Architecture](#system-architecture-and-workflow) · [Structure](#project-structure) · [Demo](#screenshots-and-local-demo) · [Setup](#installation-and-configuration) · [Technical documentation](#technical-documentation) · [Future scope and credits](#future-scope-and-credits)

## Project overview

A short route across a city can require a steep climb, pass too close to buildings or leave too little battery for the required reserve. AeroRoute AI lets students, researchers and developers explore how those constraints change the choice of route.

The simulator uses **NSGA-II**, a multi-objective evolutionary algorithm, to search for paths through a synthetic city. You can compare feasible paths against a simple climb–cruise–descend baseline, change the wind and measure how the same route performs before replanning. A fixed seed makes it easier to repeat an experiment while changing one input.

> **Simulation only.** Building heights are synthetic and the energy model is an estimate. Never use these results for real flight planning or hardware control.

## Key features

| Module | What you can do |
|---|---|
| Mission editor | Start with Urban, Long-Range or High-Wind Delivery, or configure a custom mission. Set endpoints, payload, speed, battery reserve, altitude and clearance. |
| Route search | Tune population, generations, waypoint count and seed. Track the background job and inspect how many candidates were rejected. |
| Route comparison | Compare energy (Wh), time (s), distance (m) and clearance (m). Select a chart point or choose the lowest-energy, fastest, highest-clearance or balanced route. |
| 3D playback | Inspect buildings and the restricted zone, switch between overview and follow cameras, pause, step or adjust playback speed. |
| Weather experiments | Apply a seeded wind change, evaluate the current path under the new conditions and compare it with a replanned route. |
| Exports | Download the full job, selected route or mission summary as JSON, or save metrics as CSV. |

## Technology stack

| Category | Technology | Purpose |
|---|---|---|
| Frontend | React 18, JavaScript, CSS, Vite 7 | Mission controls, state and browser build |
| Visualization | Three.js, React Three Fiber, Drei, Recharts, Lucide | City geometry, animation, interactive charts and icons |
| API | Axios, FastAPI, Pydantic, Uvicorn | JSON requests, validation and local HTTP service |
| Optimization | Python, pymoo, NumPy | NSGA-II search, vector calculations and route ranking |
| Geometry | Shapely, pyproj | Obstacle checks and a coordinate projection utility |
| Storage | Python dictionaries, JSON files | Active environments, job status and saved results |
| Development | npm, pip, ESLint, pytest, HTTPX2, Node test runner, Playwright Core | Dependency management, linting, unit, API and browser checks |

## System architecture and workflow

React handles interaction and playback. FastAPI owns the city geometry and evaluates routes. A four-thread worker pool runs searches while the browser polls for progress.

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

### From mission to result

1. **Load the city.** The API creates 49 buildings and one restricted volume. The browser receives the geometry and an environment ID.
2. **Search for routes.** Each intermediate waypoint has a lateral offset and an altitude. The solver evaluates energy, time and clearance while checking wind, airspeed, battery, altitude and collision constraints.
3. **Rank feasible paths.** The API combines feasible candidates with the baseline when valid. Weights rank normalized objectives after the search. The list can include final population members outside the Pareto front.
4. **Explore the result.** The browser can change the balanced choice locally. The full job JSON retains the original server selection. Playback interpolates distance and battery use and adds three-second pickup and delivery holds.

<details>
<summary>API request sequence and job lifecycle</summary>

```mermaid
sequenceDiagram
  participant B as Dashboard
  participant A as FastAPI
  participant W as Worker
  B->>A: Load demo city
  A-->>B: Geometry and environment ID
  B->>A: Submit mission
  A->>W: Queue search
  A-->>B: HTTP 202 and job ID
  par Background search
    W->>W: Evaluate candidates and baseline
    W->>A: Update shared job state
  and Status checks
    loop While queued or running
      B->>A: Get job status
      A-->>B: State and progress
    end
  end
  alt Job completed
    B->>A: Fetch result
    A-->>B: Routes, metrics and search statistics
  else Job failed
    A-->>B: Error in status response
  end
```

</details>

## Project structure

```text
AeroRoute-AI/
├── backend/
│   ├── app/
│   │   ├── main.py             # API, synthetic city and job management
│   │   ├── optimization/       # NSGA-II, objectives and baseline planner
│   │   ├── simulation/         # Drone, energy, collision, weather and projection
│   │   └── tests/              # Scientific core and API tests
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── main.jsx            # React entry point
│   │   ├── App.jsx             # Mission state and orchestration
│   │   ├── api/                # HTTP client and result validation
│   │   ├── components/         # Controls, 3D scene and analytics
│   │   ├── data/               # Mission presets
│   │   ├── hooks/              # Simulation clock and job polling
│   │   ├── styles/             # Responsive layout
│   │   └── utils/              # Offline city, coordinates and playback
│   ├── tests/                  # Unit and browser checks
│   ├── .env.example
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   └── vite.config.js
├── docs/screenshots/
├── .gitignore
└── README.md
```

## Screenshots and local demo

<table align="center">
  <tr>
    <th width="50%" align="center">Configure a mission</th>
    <th width="50%" align="center">Compare optimized routes</th>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="./docs/screenshots/dashboard.png"><img src="./docs/screenshots/dashboard.png" alt="Mission settings beside the synthetic city and restricted volume" width="100%"></a></td>
    <td width="50%" align="center"><a href="./docs/screenshots/results.png"><img src="./docs/screenshots/results.png" alt="Selected path and alternative routes alongside the energy and time chart" width="100%"></a></td>
  </tr>
  <tr>
    <td align="center">Set delivery points, drone parameters and wind.</td>
    <td align="center">Inspect the paths and compare their estimated costs.</td>
  </tr>
</table>

**Try the example shown above.** After setup, open the [local dashboard](http://127.0.0.1:5173), choose **Urban Delivery**, set **Generations** to **3** and click **Optimize**. Select a route, click **Simulate changing wind**, then **Replan** to compare the two runs.

## Installation and configuration

### 1. Check prerequisites

Use Git, Python 3.14, Node.js 24 with npm and a WebGL-capable browser. These runtime versions match the tested Windows setup. Google Chrome is required for the optional browser test. No database, migrations, cloud services or API keys are required.

### 2. Clone the repository

```sh
git clone https://github.com/haitikgadhiya/AeroRoute-AI.git
cd AeroRoute-AI
```

Open two terminals in this directory. Keep the API running in the first while you use the dashboard in the second.

### 3. Install and start the API

**Terminal 1 · Windows PowerShell**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

**Terminal 1 · macOS or Linux**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

If PowerShell blocks activation, skip that line and use `.\.venv\Scripts\python.exe` for both the pip and Uvicorn commands. Check [API health](http://127.0.0.1:8001/api/health) for `{"status":"ok"}`.

### 4. Configure the dashboard

The defaults work without an environment file. To change the API address, copy [frontend/.env.example](frontend/.env.example) to `frontend/.env` and edit the value before starting Vite.

| Variable | Description | Example value |
|---|---|---|
| `VITE_API_BASE_URL` | Public API origin, without the `/api` path | `http://127.0.0.1:8001` |

Vite embeds this value in browser code. Keep secrets out of it. Restart Vite or rebuild after changes. The backend reads no environment variables.

### 5. Install and start the dashboard

**Terminal 2 · Windows PowerShell**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

**Terminal 2 · macOS or Linux**

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

### 6. Open the application

| Service | Local URL |
|---|---|
| Dashboard | [127.0.0.1:5173](http://127.0.0.1:5173) |
| API | [127.0.0.1:8001](http://127.0.0.1:8001) |
| Interactive API documentation | [Swagger UI](http://127.0.0.1:8001/docs) |
| Request schemas | [OpenAPI JSON](http://127.0.0.1:8001/openapi.json) |

On later runs, activate the existing virtual environment and restart both services. Repeat dependency installation when the manifests change.

## Technical documentation

### API reference

Send POST requests as JSON. Coordinates use local metres east, north and up, with horizontal bounds of ±250 m. Wind direction specifies where the wind comes from.

| Method | Endpoint | Description | Authentication |
|---|---|---|---|
| GET | `/` | Return service status and discovery links | None |
| GET | `/api/health` | Check API availability | None |
| POST | `/api/environment/load` | Send `{"demo":true}` to get geometry, defaults and an environment ID | None |
| POST | `/api/route/optimize` | Submit `environment_id`, `start` and `goal`. Returns HTTP 202 with a job ID | None |
| GET | `/api/optimization/status/{job_id}` | Read state, progress and any worker error | None |
| GET | `/api/optimization/result/{job_id}` | Fetch candidates, selected route, baseline, statistics and output path | None |
| POST | `/api/route/evaluate` | Send `environment_id` and 2–500 three-dimensional `points` for metrics and constraint violations | None |

The optimizer accepts two or three coordinates for each of `start` and `goal`, with altitude defaulting to zero. Both route operations accept optional `drone` and `wind` objects. Optimization also accepts `nsga` and `weights`. Omitting the entire weights object gives equal shares. Within a supplied object, omitted objectives receive zero weight.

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

### Storage and security

One environment ID identifies geometry and internal Shapely obstacles. Multiple missions can reference it. Each job ID maps to state, progress, error and result. A completed result contains route points and metrics, a baseline, selection and search counts. A temporary file is atomically renamed to `backend/output/<job_id>.json`. Restarting clears both dictionaries. Saved files remain on disk and are not reloaded. Use one Uvicorn process so polling reaches the same memory.

Pydantic validates request fields, numeric ranges and coordinate shapes. The API rejects unknown fields and checks bounds before accepting a job. CORS allows browser requests from localhost and 127.0.0.1 on ports 5173 and 4173. There are no accounts, access controls or rate limits. Keep the service on loopback.

### Testing

From `backend/` with the virtual environment active, check dependencies and run the API and simulation tests.

```sh
python -m pip check
python -m pytest app/tests -q
```

From `frontend/`, run linting and the weather and playback tests. Use `npm.cmd` in PowerShell if script execution is restricted.

```sh
npm run lint
npm test
```

With both development servers running, run the Chrome test from `frontend/`. It submits real jobs, checks the JSON download, changes wind, replans, checks mobile page width and **overwrites the two gallery screenshots**.

```sh
npm run smoke
```

### Production build and local preview

From `frontend/`, build the static files in `dist/` and serve the [local preview](http://127.0.0.1:4173). Keep the API running separately.

```sh
npm run build
npm run preview -- --host 127.0.0.1
```

### Troubleshooting

| Symptom | What to check |
|---|---|
| Offline preview | Check API health and the configured origin. The synthetic preview works offline, but optimization requires the API. |
| Missing environment or job | Restarting the API clears its memory. Reload the dashboard and submit a new mission. |
| No feasible route | Review the baseline reasons, endpoint locations, clearance, altitude and reserve. The model rejects wind above 12 m/s and required airspeed above 15 m/s. |
| Blank 3D view | Check WebGL support and browser hardware acceleration. |
| Failed job | Inspect the API terminal and check write access to `backend/output/`. |

## Future scope and credits

### Proposed enhancements

- Add job cancellation, queue limits and expiry for in-memory results.
- Load visualization modules on demand to reduce the initial JavaScript download.
- Compare segment energy estimates with independent simulation datasets.

### Author and contributors

**[Haitik Gadhiya](https://github.com/haitikgadhiya)** · [Repository contributors](https://github.com/haitikgadhiya/AeroRoute-AI/graphs/contributors)

### Acknowledgements

Thanks to the maintainers of pymoo for the NSGA-II implementation, Shapely for geometry operations, FastAPI for the API framework, and Three.js and React Three Fiber for the interactive city.
