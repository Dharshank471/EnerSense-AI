# EnerSense AI

**An Integrated Data Engineering and Machine Learning Framework for Energy Prediction and Fault Detection in Smart Buildings**

EnerSense AI monitors a simulated academic building, predicts its next five seconds of demand and turns detected equipment faults into maintenance tickets. A separate experiment compares ten-minute forecasts on real household electricity records.

![Campus dashboard with simulated load, forecasts and detected incidents](documentation/screenshots/dashboard.png)

## Run locally on Windows

Install Python 3.13, Node.js 24 and npm 11. Clone the repository or extract its source ZIP. Open PowerShell at the project root.

```powershell
.\setup.bat
.\serve.bat
```

Open [the compiled app](http://127.0.0.1:8080/app) and create the first administrator with a unique password of at least 12 characters. Stop with Ctrl+C. Each checkout has its own SQLite database.

Setup installs locked dependencies, downloads and verifies the [UCI 374](https://doi.org/10.24432/C5VC8G) CSV if needed and builds the client. Internet access is required on first install. For offline data import see [dataset instructions](documentation/DATASET_INFORMATION.md). The repository contains scored results and the diagnostic tree, so you can run the demo without retraining.

## Try an incident

1. Open **Simulator**, start sampling and wait five seconds.
2. Choose an AC and inject excessive power consumption.
3. Open **Fault Detection** to see the classification, then **Maintenance** to claim the ticket.
4. Restore the device while sampling continues. After a clear reading, resolve the ticket and download the PDF or Excel summary.

## How it works

```mermaid
flowchart LR
    SIM[Virtual campus] --> API[FastAPI]
    API --> DB[(SQLite)]
    API --> ML[Decision tree and load smoothing]
    ML --> DB
    DB --> API
    API <-->|HTTP and WebSocket| UI[React and TypeScript]
    HOME[UCI 374] --> ETL[Validation and time splits]
    ETL --> TRAIN[Random Forest and XGBoost]
    TRAIN --> SCORES[Forecast results]
    EXT[UCI 235] --> CHECK[External evaluation]
    TRAIN --> CHECK
    CHECK --> SCORES
    SCORES --> API
```

| Component | Implementation |
|---|---|
| [Client](frontend/src) | React, TypeScript, Tailwind CSS and Recharts |
| [Backend](backend/app) | FastAPI, SQLAlchemy, JWT sessions, Argon2 and role checks |
| [Data engineering](data_engineering/pipelines/uci.py) | SHA-256 verification, interval checks and chronological splits |
| [Models](machine_learning) | scikit-learn, XGBoost, simulated detector and external evaluation |
| [Virtual sensors](iot_simulator/generator.py) | Scheduled devices, occupancy and six fault scenarios |

## Forecasting and validation

![Energy forecast selector and observed versus predicted consumption](documentation/screenshots/forecast.png)

| Experiment | Previous reading MAE | XGBoost correction MAE |
|---|---:|---:|
| UCI 374 appliances, 2,939 test examples | 26.72 Wh | 23.77 Wh |
| [UCI 235](https://doi.org/10.24432/C58K54) whole house, 203,291 transfer examples | 45.04 Wh | 50.26 Wh |

The first comparison is retrospective because the test period had already been inspected. The second home has a different target and no lighting input. Persistence performed better there. The decision tree scored 100% on controlled synthetic cases and 80.38% after perturbation. Physical building performance is unknown.

**Dashboard** uses separate per-building exponential smoothing. **Energy Forecast** replays residential predictions. **Meter CSV** accepts regular timestamped power measurements for isolated analysis.

## Development and tests

Use one launch mode at a time. Run `start.bat` for [Vite](http://127.0.0.1:5173) and [API docs](http://127.0.0.1:8000/docs). Run `stop.bat` in a second terminal to stop development services.

```powershell
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run build
```

The [GitHub Actions workflow](.github/workflows/verify.yml) runs setup, a dependency check and tests on Windows for pushes and pull requests. The optional Edge walkthrough runs with `.\.venv\Scripts\python.exe tests\browser_check.py`.

Run preprocessing in **Data Engineering** as an administrator or from PowerShell. These optional commands regenerate derived artifacts. Run validation after training to refresh the matching results. The external evaluation downloads UCI 235 on first use.

```powershell
.\.venv\Scripts\python.exe -m data_engineering.pipelines.uci
.\.venv\Scripts\python.exe -m machine_learning.train
.\.venv\Scripts\python.exe -m machine_learning.evaluation.validate
```

## Configuration and documentation

Use a trusted local machine. The first user can claim the administrator account. Optionally copy `.env.example` to `.env` and set `TEAM`. The default signing key changes at restart. Keep secrets, raw inputs, private databases and backups out of Git.

[Release and backup guide](documentation/RELEASE.md) · [Architecture](documentation/SYSTEM_ARCHITECTURE.md) · [Database](documentation/DATABASE_DESIGN.md) · [Dataset attribution and transformations](documentation/DATASET_INFORMATION.md)

UCI 374 is by Luis Candanedo. UCI 235 is by Georges Hebrail and Alice Berard. Both datasets are distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
