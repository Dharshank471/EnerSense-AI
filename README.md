# EnerSense AI

[![Windows build and tests](https://github.com/Dharshank471/EnerSense-AI/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/Dharshank471/EnerSense-AI/actions/workflows/verify.yml)

**An Integrated Data Engineering and Machine Learning Framework for Energy Prediction and Fault Detection in Smart Buildings**

EnerSense AI monitors a simulated academic building, forecasts its next five seconds of demand and turns abnormal device readings into maintenance tickets. A separate experiment uses real household electricity records to test whether machine learning can beat a simple forecast that repeats the previous reading.

[Quick start](#quick-start) · [Workspace tour](#workspace-tour) · [Incident walkthrough](#incident-walkthrough) · [Implementation strategy](#implementation-strategy) · [Results](#results) · [Development](#development) · [Troubleshooting](#troubleshooting)

![Campus dashboard showing live power and forecast times in IST, active and rated kW for nine rooms, and maintenance activity](documentation/screenshots/dashboard.png)

The dashboard, maintenance tickets, research replay and meter previews show **India Standard Time (IST, UTC+05:30)**. Downloaded reports and normalized meter CSVs use UTC. For example, a reading at 04:00 UTC appears as 09:30 IST.

## Quick start

Use **Windows PowerShell**, **Python 3.13**, **Node.js 24** and **npm 11**. The first setup needs internet access.

Open the **project root** in VS Code. On the team machine this is `SmartBuildingProject`, the folder containing `serve.bat`, `frontend` and `backend`. Always launch from here. Each extracted installation has its own accounts and database.

- **Clone with Git** using an account with repository access, then run all four commands below.
- **Already have the source?** Open PowerShell in the folder containing `setup.bat` and run the last two commands.

```powershell
git clone https://github.com/Dharshank471/EnerSense-AI.git
Set-Location EnerSense-AI
.\setup.bat
.\serve.bat
```

1. Wait for application startup and open [EnerSense AI](http://127.0.0.1:8080/app). The [health check](http://127.0.0.1:8080/health) should return `{"status":"ok"}`.
2. On a trusted computer, create the first administrator account with a unique password of at least 12 characters. Each fresh installation has its own SQLite database.
3. Open **Campus → Simulator**, select **Start simulator** and wait five seconds. **Dashboard** and **Live monitoring** will show the first readings.

Keep the terminal open. Press **Ctrl+C** to stop the compiled app. On subsequent launches, run `.\serve.bat` from the project root.

Setup installs the locked dependencies, verifies or downloads the UCI 374 source file and builds the React client. The repository includes the [forecast results and diagnostic tree](machine_learning/trained_models/results.json), so the demo runs without retraining.

<details>
<summary>First launch and returning users</summary>

| Create the first administrator | Sign in with a local account |
|---|---|
| ![First administrator setup](documentation/screenshots/setup.png) | ![EnerSense AI sign-in page with the campus illustration](documentation/screenshots/login.png) |

</details>

### Project folders

| Task | Location |
|---|---|
| Start the app | [First steps](START_HERE.txt) · `serve.bat` |
| Edit the interface or API | [frontend/src](frontend/src) · [backend/app](backend/app) |
| Select a prepared meter file | [frontend/exports](frontend/exports) · local CSV copies |
| Inspect the campus and research inputs | [iot_simulator](iot_simulator) · [datasets](datasets) · [data_engineering](data_engineering) |
| Review training and scores | [machine_learning](machine_learning) · [reports](reports) |
| Find guides and images | [documentation](documentation) · [screenshots](documentation/screenshots) · [daily notes](documentation/history) |
| Run checks or maintenance | [tests](tests) · [scripts](scripts) |
| Keep local data private | `database/energy.db` and `database/backups/` |

## Workspace tour

| Workspace | What you can do |
|---|---|
| **Campus** | Compare active power with equipment ratings across three floors. Select a room, then a device to inspect its latest readings. |
| **Operations** | Review flagged devices, claim tickets, check signal clearance and download PDF or Excel reports. |
| **Research** | Compare models with persistence, inspect UCI data, review external validation and analyze a meter export. |
| **Inventory** | Browse buildings, floors, rooms and devices. Administrators and building managers can edit the inventory. |

The **Campus Sim** chart holds up to 60 recent samples. The forecast overlay includes predictions received during the current browser session. Reports cover all buildings, lifetime energy, the full ticket history and UCI 374 test scores, regardless of screen filters.

<details>
<summary>Inspect a room, switch to dark mode or check the dashboard on a phone</summary>

![Room drawer listing equipment, active and rated power and links to live readings](documentation/screenshots/room.png)

<a href="documentation/screenshots/dark.png"><img src="documentation/screenshots/dark.png" width="76%" alt="Campus load and fault register in dark mode"></a>
<a href="documentation/screenshots/mobile.png"><img src="documentation/screenshots/mobile.png" width="21%" alt="Power trend and floor register on a phone"></a>

</details>

## Incident walkthrough

The default campus has **3 floors, 9 rooms and 53 devices**. Try this workflow with one air conditioner while the simulator is running.

| Step | Action | What to verify |
|---|---|---|
| 1 | In **Simulator**, select an AC, choose **Excessive power consumption** and click **Inject fault**. | A 1,800 W unit draws 2.97 kW in this scenario. |
| 2 | Open **Operations → Fault Detection** after the next sample. Select **Review tickets** on the flagged row. | Maintenance opens with the device filter applied. |
| 3 | In **Maintenance**, click **Claim**. | The ticket moves from **Open** to **In progress**. Repeated readings leave one ticket for this episode. |
| 4 | In **Simulator**, choose **Restore device**. Keep sampling. | After a normal reading, the signal changes to **Cleared**. The ticket remains assigned. |
| 5 | Return to **Maintenance**, click **Resolve**, then download the PDF or Excel file. | The report includes the resolved ticket and its owner. |

**Why two states?** A normal measurement tells the system that the symptom has cleared. Resolving the ticket records that a person reviewed the incident. The assigned operator or an administrator can resolve a cleared ticket.

![Maintenance queue showing active, cleared and resolved incidents with opening and update times in IST](documentation/screenshots/maintenance.png)

Use **↑** and **↓** to scan focused table rows, **Home** and **End** to jump to the first or last row, and **Tab** to reach available actions.

[Simulator controls](documentation/screenshots/simulator.png) · [Live readings](documentation/screenshots/live.png) · [Flagged devices](documentation/screenshots/faults.png)

## Implementation strategy

The React and TypeScript client uses Recharts to visualize results from the FastAPI backend. SQLAlchemy stores operational records in SQLite.

The application keeps three data paths separate. The campus simulator drives operations, residential records support forecasting research, and uploaded meter files are analyzed only for the current request.

```mermaid
flowchart TD
    subgraph Campus["Simulated campus"]
        Devices["Virtual devices"] --> Samples["Five-second readings"]
        Samples --> Load["Building load forecast"]
        Samples --> Tree["Fault classifier"]
        Tree --> Tickets["Alerts and tickets"]
        Samples --> DB[(SQLite)]
        Load --> DB
        Tickets --> DB
    end
    subgraph Research["Residential experiments"]
        U374["UCI 374"] --> Prep["Validate and create lag features"]
        Prep --> Models["Train and compare forecasts"]
        Models --> Transfer["Evaluate frozen model"]
        U235["UCI 235"] --> Transfer
        Models --> Outputs["Saved results"]
        Transfer --> Outputs
    end
    DB <--> API["FastAPI"]
    Outputs --> API
    CSV["Meter CSV"] --> Review["Local file validation and preview"]
    Review -->|Confirmed upload| API
    API --> Analysis["Request-only meter analysis"]
    API <-->|HTTP and WebSocket| UI["React dashboard"]
```

### 1. Collect observations and forecast campus demand

The [simulator](iot_simulator/generator.py) uses room schedules, occupancy and equipment ratings. The [sampling service](backend/app/services/__init__.py) calculates active power in kW as `volts × amperes × power factor / 1,000` and interval energy in kWh as `kW × elapsed seconds / 3,600`. It stores UTC timestamps and applies Indian local time to operating schedules.

The [campus forecaster](backend/app/services/campus.py) sums device power by building. It starts from the current reading, then applies exponential smoothing.

```text
next load = 0.65 × current load + 0.35 × previous forecast
```

A 4 kW observation and a 2 kW prior forecast yield **3.30 kW** for the next five seconds. The dashboard averages absolute errors for matched observations among the last 60 forecasts. After a gap, the estimate restarts from the new reading if it falls outside the two-second matching window.

### 2. Detect faults and manage incidents

The [decision tree](machine_learning/fault_detection/features.py) uses voltage, load relative to rated power, temperature, repeated readings and off-schedule activity. It excludes the injected status label. The six scenarios cover excessive consumption, AC malfunction, offline sensors, stuck sensors, unexpected nighttime usage and high temperature.

The service saves a new detection, alert and ticket in the same transaction as its readings. It keeps simulator commands separate from detected events so a prediction cannot trigger its own input. The [maintenance API](backend/app/routes/operations.py) checks assignment and signal clearance before resolution.

### 3. Prepare historical data and train models

| Stage | Implementation | Check |
|---|---|---|
| Ingest | [Bootstrap](scripts/bootstrap.py) verifies the original CSV against a known SHA-256 digest. | Existing raw files are preserved. |
| Validate | [Pipeline](data_engineering/pipelines/uci.py) checks timestamps, missing values, finite measurements and nonnegative appliance energy. | 19,735 records at ten-minute intervals. |
| Build features | Shift observations before computing lags and rolling means. Use the first 144 rows for one day of history. | No target-interval measurement enters its own forecast. |
| Split | Keep examples in time order. | 13,713 training, 2,939 validation and 2,939 test examples. |
| Select | [Training](machine_learning/train.py) compares persistence, Random Forest, direct XGBoost and XGBoost correction by validation MAE. | The correction model predicts the change from the previous reading. |
| Evaluate | [Validation](machine_learning/evaluation/validate.py) applies the frozen model to another household and perturbs synthetic fault features. | Report transfer and noise sensitivity separately. |

<details>
<summary>View the UCI 374 data checks and chronological splits</summary>

![Data Engineering showing source quality, daily appliance energy and the training, validation and test periods in IST](documentation/screenshots/engineering.png)

</details>

### 4. Analyze a meter export

In **Research → Meter CSV**, an administrator, building manager or maintenance engineer can measure peak demand in kW and total energy in kWh. Choose a UTF-8 file with at least two readings. Each timestamp needs a UTC offset or `Z`.

1. **Inspect locally.** Select **Choose CSV**. Files up to 512,000 bytes are checked directly in the page. Larger files use a [browser worker](frontend/src/services/meter.worker.ts). If the worker cannot start, the page runs the same checks locally.
2. **Review the selection.** Compare size, row count, interval, peak and energy. The [converter](frontend/src/services/meter.ts) maps common column names, drops invalid power rows, normalizes timestamps to UTC and combines simultaneous readings from distinct device IDs. Time-weighted resampling can reduce short peaks. Check the preview before continuing.
3. **Save or upload.** Save a separate trimmed CSV locally or confirm the selected upload. The API accepts up to 2,000,000 bytes, with nonnegative power and regular intervals of at most one day. Peak and energy cover the entire upload. The response chart shows the last 144 samples at most.

![Meter CSV preview in IST showing UCI 374 reduced from 5,596 KB to 507.2 KB while retaining 1,928.01 kWh](documentation/screenshots/meter.png)

For **processed UCI 374** files, select `clean.csv`, `train.csv`, `validation.csv` or `test.csv` from the pipeline output and choose **Upload trimmed copy**. Each ten-minute Wh value becomes average kW. A final timestamp closes the last interval. The replay treats unzoned research timestamps as UTC clock labels. Real meter readings need explicit offsets.

If you already have `frontend/exports/uci374-clean-meter-utc.csv`, choose **Upload original**. These local files stay outside Git. Use **Save trimmed CSV** to create a separate export in that folder. You can also try this small file.

```csv
timestamp,power_kw
2026-01-01T05:30:00+05:30,1.20
2026-01-01T05:35:00+05:30,1.35
2026-01-01T05:40:00+05:30,1.50
```

The [meter adapter](backend/app/routes/meters.py) holds each reading until the next timestamp. This example produces **0.2125 kWh** over ten minutes and a **1.50 kW** peak. Uploaded measurements stay out of training, simulation and ticket history.

## Results

**The correction model lowered test MAE by 2.95 Wh on UCI 374. Persistence led by 5.22 Wh on UCI 235.** The two homes measure different electrical loads. In **Research → Energy Forecast**, select a method to change the replay and compare signed differences against the previous reading.

| UCI 374 appliance forecast | Validation MAE (Wh) | Test MAE (Wh) | Test RMSE (Wh) | Test R² |
|---|---:|---:|---:|---:|
| Previous reading | 25.78 | 26.72 | 66.79 | 0.461 |
| Random Forest | 33.42 | 50.70 | 81.85 | 0.190 |
| Direct XGBoost | 32.58 | 79.77 | 104.84 | −0.328 |
| **XGBoost correction** | **23.08** | **23.77** | **61.27** | **0.546** |

MAE measures average absolute error. RMSE gives more weight to large errors. Lower values are better for both. The correction reduced test MAE by about 11% relative to the previous reading. The team had already inspected this period before refining the model, so the comparison is retrospective. The experiment measured prediction error. Energy savings remain unverified.

- **External household.** On 203,291 usable UCI 235 examples, persistence achieved **45.04 Wh MAE** and the frozen correction model achieved **50.26 Wh**. This home measures whole-house consumption and lacks the lighting input.
- **Simulated fault detection.** Accuracy fell from **100%** on 6,636 controlled examples to **80.38%** after perturbing measurements and operating indicators. The false positive rate was **3.97%**. Physical equipment performance remains unknown.

[Per-interval predictions](reports/uci_predictions.csv) · [Transfer and fault metrics](reports/validation.json) · [Dataset provenance](documentation/DATASET_INFORMATION.md)

<details>
<summary>Compare the UCI 374 test replay with the external UCI 235 evaluation</summary>

![UCI 374 forecast replay in IST with MAE, RMSE, R² and differences from persistence](documentation/screenshots/forecast.png)

![UCI 235 validation showing lower error for persistence and the separate simulated fault stress test](documentation/screenshots/validation.png)

</details>

## Development

Use one launch mode at a time. Both modes use the same local database.

| Mode | Start | Application | Stop |
|---|---|---|---|
| Compiled demo | `.\serve.bat` | [App](http://127.0.0.1:8080/app) · [API docs](http://127.0.0.1:8080/docs) | Ctrl+C |
| Development | `.\start.bat` | [Vite](http://127.0.0.1:5173) · [API docs](http://127.0.0.1:8000/docs) | `.\stop.bat` in another terminal |

### Reproduce the experiments

An administrator can select **Research → Data Engineering → Run Pipeline** to create the splits and register the run. Model training is a separate step. To regenerate all outputs, close any open output CSVs and run these commands in order from the project root.

```powershell
.\.venv\Scripts\python.exe -m data_engineering.pipelines.uci
.\.venv\Scripts\python.exe -m machine_learning.train
.\.venv\Scripts\python.exe -m machine_learning.evaluation.validate
```

Training replaces the saved model artifacts and prediction replay. Validation downloads UCI 235 on first use and records the model digest. Rerun validation after each training run so the UI can verify that the scores match the model.

### Verify a change

The [Windows workflow](.github/workflows/verify.yml) installs dependencies, verifies the primary dataset, builds the frontend and runs tests on pushes and pull requests. Run these checks locally after setup.

```powershell
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest -q
node --test frontend/src/services/meter.test.mjs
npm.cmd --prefix frontend run build
```

For an optional end-to-end check with Microsoft Edge, run `.\.venv\Scripts\python.exe tests\browser_check.py` after building. It uses a temporary database and browser profile on port 18673. See the [frontend verification notes](frontend/src/VERIFICATION.md) for upload, keyboard and reconnect checks.

### Where to make changes

| Area | Start here | Keep this behavior covered |
|---|---|---|
| UI and live updates | [React client](frontend/src) · [FastAPI entry point](backend/app/main.py) | Sign-in, reconnects, mobile layout and role-specific actions |
| Inventory and storage | [SQLAlchemy models](backend/app/models) · [Database design](documentation/DATABASE_DESIGN.md) | Foreign keys, migrations for existing tables and restart persistence |
| Fault scenarios | [Simulator](iot_simulator/generator.py) · [Feature extraction](machine_learning/fault_detection/features.py) | Identical features during training and inference, with labels excluded |
| Forecast experiments | [Training](machine_learning/train.py) · [Model tests](tests/test_models.py) | Chronological evaluation, baseline comparison and reproducible metrics |

For a team change, branch from the latest `main`, add a regression test for the behavior you change and open a pull request. For model changes, include the baseline, split dates and validation metrics so reviewers can reproduce the comparison.

## Deployment and access

The application is designed for a trusted local computer with a single Uvicorn worker. All signed-in roles can inspect dashboards and download operational reports. Administrators create accounts and run preprocessing. Building managers edit inventory. Administrators, building managers and maintenance engineers can operate the simulator and claim tickets.

Copy [`.env.example`](.env.example) to `.env` only if you need overrides. `TEAM` controls the displayed team name, `DATABASE_URL` selects the database and `JWT_SECRET` sets the signing key. The default key changes on restart. Keep credentials, databases, backups and raw uploads out of Git.

Run `.\.venv\Scripts\python.exe -m scripts.backup` to create a checked SQLite snapshot. See the [release and recovery guide](documentation/RELEASE.md) for restoration steps.

### Before a physical pilot

1. Map meters to buildings and devices. Verify units, time zones, clock drift and missing intervals against calibrated readings.
2. Reserve a future evaluation period before tuning. Compare each building with persistence and measure false alarms per device-day against technician-confirmed incidents.
3. Run in observation mode first. Agree on alert ownership, retention and recovery procedures before connecting operational systems or exposing the app beyond loopback.

## Troubleshooting

| Symptom | Next step |
|---|---|
| Setup cannot fetch UCI 374 | Follow the [manual import instructions](documentation/DATASET_INFORMATION.md), then rerun `.\setup.bat`. |
| Dashboard has no readings | Start the simulator and wait for a sample. Check `/health` on the active API port. |
| A cleared device still has an open ticket | Claim the ticket, keep sampling until **Cleared** appears, then select **Resolve** as the owner or administrator. |
| Validation is unavailable after training | Run `.\.venv\Scripts\python.exe -m machine_learning.evaluation.validate` to refresh the matching scores. |
| A processed CSV is locked | Read `output_dir` in the pipeline result. The pipeline can publish a complete set in a separate run folder. |

## Data credits

- [Appliances Energy Prediction, UCI 374](https://doi.org/10.24432/C5VC8G) — Luis Candanedo.
- [Individual Household Electric Power Consumption, UCI 235](https://doi.org/10.24432/C58K54) — Georges Hebrail and Alice Berard.

Both datasets use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [data transformations](documentation/DATASET_INFORMATION.md) and [system architecture](documentation/SYSTEM_ARCHITECTURE.md) for implementation details.
