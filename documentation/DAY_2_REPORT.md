# Day 2 progress

Run from the project root in PowerShell

```powershell
.\.venv\Scripts\python.exe -m data_engineering.pipelines.uci
```

The job verifies the original CSV SHA-256 before registration. It records the dataset and each accepted run in SQLite. A mismatch stops ingestion before any database writes. Missing values, duplicate timestamps, irregular intervals, negative appliance use or nonfinite measurements fail validation. Original timestamps are retained without assuming a timezone. The raw file remains unchanged.

Repeat runs reuse identical CSVs in datasets/processed/uci374. If an existing CSV differs or access is denied, the pipeline writes a complete set to a unique run subfolder. Use output_dir in the printed report to locate the current files. The parent directory must allow new files. clean.csv contains sorted observations. train.csv, validation.csv and test.csv contain one-step examples. manifest.json records provenance, split ranges and validation scores.

The target is appliance energy in Wh for a ten-minute interval. At each step only calendar fields and previous observations are available. Random columns are excluded. A one-day lag requires 144 warm-up rows. The 19,591 remaining examples split chronologically into 13,713 training, 2,939 validation and 2,939 test rows. This is rolling one-step forecasting with observed history available after each step.

Validation mean absolute error was 25.78 Wh for repeating the last value and 52.48 Wh for repeating the value one day ago. Keep test outcomes reserved for final evaluation. No model has been trained.

The launcher waits for backend health before starting Vite. The dashboard streams changes and requests up to 60 aggregate power samples instead of 1,500 individual readings. Routine HTTP access logs are disabled. Application errors remain visible.

Two pytest tests passed. The production build passed. An isolated headless Edge walkthrough created an administrator, started simulation, displayed 53 live rows, stopped simulation and signed out. The repeat check showed no startup proxy errors. Remaining work includes labelled fault scenarios, model comparison, longer-run telemetry performance and the existing bundle size and test-client warnings.
