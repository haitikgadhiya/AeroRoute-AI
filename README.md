<h1 align="center">AeroRoute AI</h1>
<p align="center">A 3D drone delivery simulator that uses AI to find and compare routes.</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.14-3776AB?logo=python&logoColor=white" alt="Python 3.14">
  <img src="https://img.shields.io/badge/FastAPI-0.169-00796B?logo=fastapi&logoColor=white" alt="FastAPI 0.169">
  <img src="https://img.shields.io/badge/React-18-20232A?logo=react" alt="React 18">
  <img src="https://img.shields.io/badge/AI-NSGA--II-6545A4" alt="AI algorithm NSGA-II">
</p>

<p align="center"><a href="https://github.com/haitikgadhiya/AeroRoute-AI">GitHub repository</a></p>

**Contents**

[Overview](#overview) | [How AI works](#how-the-ai-works) | [Features](#features) | [Tech stack](#tech-stack) | [Workflow](#workflow) | [Structure](#project-structure) | [Screenshots](#screenshots) | [Setup](#run-locally) | [Developer guide](#developer-guide) | [Credits](#future-plans-and-credits)

## Overview

Should a delivery drone fly over a tall building or go around it? Climbing takes energy, while a detour adds distance. Wind and payload can change which route works best.

AeroRoute AI lets students and developers explore that question in a simulated city. Choose two locations, set the weather and watch the drone follow a route in 3D.

> **Simulation only.** The city is fictional and the energy estimates are approximate. Never use these results to guide a real drone.

### How the AI works

AeroRoute AI uses **NSGA-II**, an AI algorithm inspired by natural selection. It searches for routes that balance **energy use, flight time and distance from obstacles**.

1. **Create routes.** The algorithm starts with a group of possible paths between the pickup and delivery points.
2. **Test each route.** The simulator estimates battery use, flight time and distance from obstacles. It also checks for collisions, restricted areas and flight limits.
3. **Improve the routes.** The algorithm combines parts of promising paths and makes small changes to create a new generation of routes.
4. **Compare the results.** You choose how much energy, time and clearance matter. The app highlights a route that balances those priorities.

The algorithm runs a new search for each mission. It needs no training data or external AI service.

## Features

- Choose an urban, long-range or high-wind delivery scenario.
- Change the payload, speed, battery reserve or maximum altitude.
- Compare routes on a chart and follow the drone with the 3D camera.
- Change the wind and see whether the same route still works.
- Download routes as JSON or compare flight metrics in a CSV file.

## Tech stack

| Area | Technology | Purpose |
|---|---|---|
| Frontend | React, Vite, Recharts | Mission controls and charts |
| 3D simulation | Three.js, React Three Fiber | City, drone and flight paths |
| Backend | Python, FastAPI | Handle requests and run simulations |
| AI and geometry | pymoo, NumPy, Shapely | Search for routes and check for collisions |
| Storage | Python dictionaries, JSON files | Track active jobs and save results |

## Workflow

```mermaid
flowchart TD
    A[React dashboard] -->|Mission settings| B[FastAPI]
    B --> C[NSGA-II route search]
    C --> D[Energy and collision checks]
    D -->|Scores for the next generation| C
    C -->|Final routes| B
    B -->|Results| A
    B --> E[Saved JSON file]
```

While the search runs, the dashboard checks its progress. When it finishes, you can compare routes with a reference path that climbs above the buildings, flies across the city and descends.

## Project structure

```text
AeroRoute-AI/
├── backend/
│   ├── app/
│   │   ├── main.py          API and background jobs
│   │   ├── optimization/    Route search and ranking
│   │   ├── simulation/      Wind, energy and obstacles
│   │   └── tests/           Backend tests
│   └── requirements.txt
├── frontend/
│   ├── src/                 Dashboard and 3D scene
│   ├── tests/               Unit and browser tests
│   └── package.json
├── docs/screenshots/
└── README.md
```

## Screenshots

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

## Run locally

Install **Git**, **Python 3.14** and **Node.js 24** with npm. No database or API key is required.

### 1. Download the project

Skip this step if you already have the project.

```sh
git clone https://github.com/haitikgadhiya/AeroRoute-AI.git
cd AeroRoute-AI
```

Open two terminals in the project folder. Keep both running.

### 2. Start the backend in terminal 1

**Windows PowerShell**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

<details>
<summary>macOS or Linux</summary>

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

</details>

### 3. Start the dashboard in terminal 2

The default settings work without an environment file. If you change the API address, set this value in `frontend/.env` before starting the dashboard.

| Variable | Description | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Backend address | `http://127.0.0.1:8001` |

**Windows PowerShell**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1
```

<details>
<summary>macOS or Linux</summary>

```bash
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

</details>

### 4. Try your first delivery

Open the [dashboard](http://127.0.0.1:5173). For a quick first run, select **Urban Delivery**, set **Generations** to **3** and click **Optimize**. Once the routes appear, click **Simulate changing wind**, then **Replan** to compare the results.

On later runs, skip environment creation and dependency installation. Activate the existing Python environment and start both services.

## Developer guide

The [API documentation](http://127.0.0.1:8001/docs) lets you try requests while the backend is running. The server validates inputs and has no login system. Keep it local. Restarting clears active jobs, but saved results remain in `backend/output/`.

<details>
<summary>API endpoints</summary>

| Method | Endpoint | Purpose | Authentication |
|---|---|---|---|
| GET | `/` | View service information | None |
| GET | `/api/health` | Check the server | None |
| POST | `/api/environment/load` | Load the city and get its ID | None |
| POST | `/api/route/optimize` | Submit a mission and get a job ID | None |
| GET | `/api/optimization/status/{job_id}` | Check progress | None |
| GET | `/api/optimization/result/{job_id}` | Get routes and metrics | None |
| POST | `/api/route/evaluate` | Test an existing route | None |

</details>

<details>
<summary>Tests and local build</summary>

In `backend/` with the virtual environment active, run the pytest suite.

```sh
python -m pytest app/tests -q
```

In `frontend/`, run the checks and preview the build at [localhost:4173](http://127.0.0.1:4173).

```sh
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

With Chrome and both development servers running, `npm run smoke` tests the full workflow and replaces the two screenshots.

</details>

## Future plans and credits

**Possible improvements** include saving mission history in the dashboard and adding a way to cancel long searches.

**Author** | [Haitik Gadhiya](https://github.com/haitikgadhiya) | [Contributors](https://github.com/haitikgadhiya/AeroRoute-AI/graphs/contributors)

Thanks to the teams behind pymoo, FastAPI and Three.js for the optimization, API and 3D tools used here.
