<h1 align="center">AeroRoute AI</h1>
<p align="center">A 3D drone delivery simulator that uses AI to find and compare routes.</p>

## What does it do?

Imagine a drone delivering a package across a city. Flying over a tall building might save time, but climbing could use more battery. Flying around it might take longer and leave more distance between the drone and nearby buildings.

AeroRoute AI lets you try both strategies in a simulated city. Choose a pickup point and a destination, set the wind and battery capacity, then watch the drone follow a route in 3D.

## How does it use AI?

AeroRoute AI uses **evolutionary algorithms**, an AI technique inspired by natural selection. The algorithm used here is called **NSGA-II**.

1. **Create routes.** The algorithm starts with a group of possible paths between the pickup and delivery points.
2. **Test each route.** The simulator estimates battery use, flight time and distance from obstacles. It also checks for collisions, restricted areas and flight limits.
3. **Improve the routes.** The algorithm combines parts of promising paths and makes small changes to create a new generation of routes.
4. **Compare the results.** You choose how much energy, time and clearance matter. The app highlights a route that balances those priorities.

The algorithm runs a new search for each mission. It needs no training data or external AI service.

## What you can try

- Choose an urban, long-range or high-wind delivery scenario.
- Change the payload, speed, battery reserve or maximum altitude.
- Compare routes on a chart and follow the drone with the 3D camera.
- Change the wind and see whether the same route still works.
- Download routes as JSON or compare flight metrics in a CSV file.

> This project is for learning and simulation only. The city is fictional. Never use these results to guide a real drone.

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

## Built with

| Part | Tools |
|---|---|
| Dashboard and charts | React, Vite, Recharts |
| 3D city and drone | Three.js, React Three Fiber |
| Backend API | Python, FastAPI |
| AI route search | pymoo, NumPy |
| Collision checks | Shapely |

## Run locally

Install **Git**, **Python 3.14** and **Node.js 24** with npm. No database or API key is required.

If you already have the project, skip the download step.

```sh
git clone https://github.com/haitikgadhiya/AeroRoute-AI.git
cd AeroRoute-AI
```

Open two terminals in the project folder. Keep both running.

### Terminal 1 - Start the backend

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

### Terminal 2 - Start the dashboard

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

Open the [dashboard](http://127.0.0.1:5173). For a quick first run, select **Urban Delivery**, set **Generations** to **3** and click **Optimize**. Once the routes appear, click **Simulate changing wind**, then **Replan** to compare the results.

On later runs, skip environment creation and dependency installation. Activate the existing Python environment and start both services.

<details>
<summary>Developer notes</summary>

- [Backend](backend/app/) handles route search, simulation and the [API](http://127.0.0.1:8001/docs).
- [Frontend](frontend/src/) displays the controls, 3D city and charts.
- The dashboard connects to `http://127.0.0.1:8001` by default. To change it, set `VITE_API_BASE_URL` in `frontend/.env` and restart Vite.
- Results are saved in `backend/output/`. Restarting the backend clears active jobs.
- Run `python -m pytest app/tests -q` in `backend/` with the virtual environment active. In `frontend/`, run `npm test`, `npm run lint` and `npm run build`.

</details>

## Author

[Haitik Gadhiya](https://github.com/haitikgadhiya) | [Contributors](https://github.com/haitikgadhiya/AeroRoute-AI/graphs/contributors)
