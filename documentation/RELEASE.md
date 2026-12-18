# Release guide

## Installation and operating modes

Extract the project to a writable folder on Windows. Use Python 3.13 and Node 24 with npm. Open PowerShell in the extracted folder. Run .\setup.bat once. It installs packages and builds the client. A complete release archive contains the UCI source, trained results and validation artifact. A source checkout downloads UCI 374 during setup. UCI 235 is downloaded only when regenerating validation. Credentials are never included in the package. On first use, create an administrator on the trusted local machine.

Use only one launch mode at a time. Both use the same SQLite file. The local deployment serves the compiled assets, API and WebSocket together. Start it with .\serve.bat and open http://127.0.0.1:8080/app. Use Ctrl+C in that window to stop it. Rebuild after changing the client. The development launcher .\start.bat uses http://127.0.0.1:5173 and http://127.0.0.1:8000. Stop development servers using .\stop.bat in another window.

The service binds to loopback. No public hosting, physical controller or cloud account is configured. Keep the single-worker model for SQLite, the simulator and the in-memory login limiter. The development proxy shares a client address for the 20-login-per-minute limit. Do not expose initial setup to a network. Before public operation arrange hosting, HTTPS, secret management, site-specific access control, retention, load testing and independent review.

## Project map

| Location | Responsibility |
|---|---|
| backend/app | API routes, authentication, services, schemas and SQLAlchemy tables |
| frontend/src | React shell, research and operations pages, API client |
| data_engineering/pipelines | Hash verification, validation, time splits and publication |
| machine_learning | Training, tree inference, transfer and stress evaluation |
| iot_simulator | Environment, schedule, power and fault generation |
| datasets | Raw UCI files, derived partitions and separately marked synthetic data |
| database | Local SQLite and private snapshots, excluded from distribution |
| reports | Forecast replay and experiment results |
| scripts | Data inspection, startup supervision, backup, packaging and document generation |
| tests | API, regression and headless Edge checks |
| documentation | Architecture, schema, provenance and viva |

## Reproduce from source

The release is ready to demonstrate after installation. Rebuilding generated outputs is optional. The first preprocessing run creates the processed splits and populates the new database's pipeline history. Use only trusted locally generated model files. Start in the project root. The validation command downloads UCI 235 if missing. It checks the original archive hash. Training regenerates saved models, so rerun validation afterwards. Close CSV and Office files before replacement.

```powershell
.\.venv\Scripts\python.exe scripts\dataset.py --download
.\.venv\Scripts\python.exe -m data_engineering.pipelines.uci
.\.venv\Scripts\python.exe -m machine_learning.train
.\.venv\Scripts\python.exe -m machine_learning.evaluation.validate
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe tests\browser_check.py
```

The Edge check uses a temporary local profile, test data, a free port 18673 and the installed Microsoft Edge executable. It checks page width at 390 pixels and exercises core interactions. A browser viewport check cannot establish performance on all devices.

## Packaging

For a source checkout, run the reproduction commands and .\.venv\Scripts\python.exe iot_simulator/generator.py before running .\.venv\Scripts\python.exe -m scripts.package_release. The package also requires the original UCI archives. The software archive is reports/EnerSense_Software.zip.

## Field inputs and research limits

Dashboard forecasts simulated load for each building over five seconds. After long gaps the forecast restarts from the latest measurement. The value of 0.65 for exponential smoothing is a demonstration choice. The historical Energy Forecast screen remains specific to UCI 374. Validation presents UCI 235 transfer results and a separate perturbation experiment. The measurement targets differ. Results from these panels do not establish physical campus accuracy.

Meter CSV accepts UTF-8 files of up to 2 MB. Operators may supply nonnegative kW samples at a regular interval up to one day, with explicit UTC offsets and headers timestamp,power_kw. The preview and left-endpoint energy integration stop at the last timestamp. Uploaded data is processed temporarily and is excluded from training, incident creation and simulation. No live device connection has been commissioned.

## Backup and recovery

Run .\.venv\Scripts\python.exe -m scripts.backup for a timestamped, integrity-checked snapshot under database/backups. Keep copies private because they contain account hashes, activity and operational records. Stop all services before recovery. Preserve the current database and any SQLite sidecars. Restore by pointing DATABASE_URL in .env to a separate writable copy of a verified snapshot, for example sqlite:///database/recovered.db, then restart and check inventory, login and tickets. Keep the original until recovery is confirmed. Continuous simulation accumulates readings every five seconds. Stop it after demonstrations and monitor available storage. There is no automatic destructive cleanup.

## Checks and limitations

The Windows installation rehearsal used a new virtual environment and npm installation on the development computer. The backend tests and isolated browser walkthrough ran against disposable databases. Existing warnings cover the HTTPX test-client transition and the JavaScript bundle size. Independent on-site measurement, institution-specific approval, public hosting and production-scale testing remain outside this local release.
