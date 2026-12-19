# EnerSense AI | Day 4 engineering notes

**An Integrated Data Engineering and Machine Learning Framework for Energy Prediction and Fault Detection in Smart Buildings**

## Scope and evidence

This local academic prototype answers two separate questions. The residential experiment predicts appliance energy ten minutes ahead using historical UCI observations. The academic building simulator demonstrates how measurements can trigger maintenance actions. No campus energy consumption was measured. No savings or real-world detection accuracy have been established.

The [architecture](../SYSTEM_ARCHITECTURE.md), [database diagram](../DATABASE_DESIGN.md), [data provenance](../DATASET_INFORMATION.md) and [setup instructions](../../README.md) describe the implementation. The Day 3 report records the initial experiment. This report supersedes its model selection and incident handling.

## Forecast method and results

The UCI source has 19,735 ten-minute observations. After 144 warm-up intervals the chronological split contains 13,713 training, 2,939 validation and 2,939 test examples. At each target time, all measurement inputs are historical. The replay is a series of one-step predictions, not an uninterrupted day-ahead forecast.

The additional XGBoost regressor predicts the change from the last appliance measurement. It uses the previous reading, mean of six preceding readings, one-hour and one-day lags, hour, weekday and previous lighting consumption. It minimizes absolute error. Training uses seed 42, 100 trees and learning rate 0.07. Validation MAE was 23.39 Wh for depth 3 and 23.08 Wh for depth 5. The selected correction is added to the previous observation and constrained to nonnegative values.

| Method | Validation MAE (Wh) | Test MAE (Wh) | Test RMSE (Wh) | Test R² |
|---|---:|---:|---:|---:|
| Previous interval | 25.78 | 26.72 | 66.79 | 0.461 |
| Random Forest | 33.42 | 50.70 | 81.85 | 0.190 |
| Original XGBoost | 32.58 | 79.77 | 104.84 | -0.328 |
| XGBoost correction | 23.08 | 23.77 | 61.27 | 0.546 |

The correction reduced test MAE by about 11% relative to the previous interval. Day 3 had already exposed the test period. Treat this as a retrospective comparison. Obtain a new period or independent household before claiming generalization. This result measures forecast error, not a reduction in energy use.

## Detection and maintenance

A decision tree trained on 19,908 simulated examples recognized six fault classes and normal operation. All 6,636 later synthetic examples were classified correctly. The same generator defined both periods, including a distinctive 42-degree high-temperature signal. Independent labels, realistic noise, missing telemetry and unseen devices remain important tests.

New alerts are generated from measurements every five seconds while simulation runs. A continuous episode opens one ticket per device and classification. A different classification ends that episode. A cleared reading ends the signal without closing the ticket. Stopping simulation preserves the last signal. Alerts appear inside the application only.

Administrators, Building Managers and Maintenance Engineers can claim unassigned tickets. An owner or administrator can resolve a claimed ticket after the signal clears. Claim and resolve actions are recorded in the activity log. All authenticated users can view the queue and export PDF and Excel reports, including ticket ownership. Reports separate lifetime simulated measurements, UCI test scores and incident history. Earlier injection logs are preserved without retroactive tickets.

## Reproduction and verification

From the project root in PowerShell, the optional regeneration commands below overwrite derived models and predictions. Keep the original UCI file unchanged.

```powershell
.\.venv\Scripts\python.exe -m machine_learning.train
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run build
```

Ten tests passed, including output file access failures, temporal features, authentication, authorization, simulation, model scoring, incident deduplication, resolution, database persistence, workbook contents, empty exports and PDF pagination. TypeScript and Vite built successfully. An isolated Edge session exercised model switching, live detection, claiming, restoration, resolution and generation of both report blobs. The check intercepted downloads in memory.

The Starlette test client warns about HTTPX deprecation and Vite warns of a 709 kB JavaScript bundle. Use one local server worker. Before wider deployment add telemetry retention, independent validation, rate limits, operational monitoring, backups and production authentication controls. The SQLite prototype has not been load-tested or migrated to PostgreSQL.
