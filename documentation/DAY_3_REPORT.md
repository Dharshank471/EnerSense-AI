# Day 3 model report

## Reproduce the experiment

Run from the repository root with the pinned dependencies. Close open output CSVs before regenerating results. The raw UCI file must match the original checksum.

```powershell
.\.venv\Scripts\python.exe -m machine_learning.train
.\.venv\Scripts\python.exe -m pytest -q
```

Training regenerates the chronological features from the verified raw file using the Day 2 transformation. This avoids stale or locked processed CSVs. Seed 42 is fixed. Training replaces generated models and evaluation files. The authenticated API reads machine_learning/trained_models/results.json. The browser can switch methods without retraining. The web pipeline button handles preprocessing only.

## Energy Forecast

The target is residential appliance energy in Wh at the next 10-minute timestamp. Model fitting uses the first 13,713 examples. Selection uses mean absolute error on the next 2,939. The final 2,939 examples are a chronological holdout. Each prediction uses available measurements through the preceding interval. The 24-hour chart replays the last 144 forecasts. The estimate for 2016-05-27 18:10 is beyond the dataset and has no measured target.

| Method | Validation MAE (Wh) | Test MAE (Wh) | Test RMSE (Wh) | Test R² |
|---|---:|---:|---:|---:|
| Previous interval | 25.78 | 26.72 | 66.79 | 0.461 |
| Random Forest | 33.42 | 50.70 | 81.85 | 0.190 |
| XGBoost | 32.58 | 79.77 | 104.84 | -0.328 |

The previous interval baseline wins by validation MAE. Both learned models showed poorer generalization on the later period. Negative R² means XGBoost had greater squared error than a constant equal to the test mean. Future experiments should use rolling validation within the earlier data and a new untouched period for final confirmation.

Joblib artifacts are saved locally under machine_learning/trained_models. The predictions for every holdout row are in reports/uci_predictions.csv. These forecasts apply only to the UCI home. No conversion to simulated campus demand was attempted.

## Fault Detection

The decision tree uses voltage, fraction of rated power, temperature, whether measurements repeated and whether a load is off schedule. It never receives the status label. Synthetic paired readings use the same simulator as the application. The first 21 days generated 19,908 training examples. The following seven days generated 6,636 evaluation examples. The labelled features are in datasets/simulated/fault_examples.csv. Tree splits and per-class scores are in results.json.

The exported tree achieved 100% accuracy on these controlled synthetic examples. The same generator produces both periods with distinct signatures such as zero offline voltage. This cannot establish performance on physical equipment or estimate false alarm rates in real buildings. The class mix is artificial. Validate on independent noisy telemetry before operational use.

The page automatically classifies the latest stored simulated samples as new readings arrive. Results are computed on request and do not create persistent alerts. The Dashboard fault count tracks injected scenarios. The detector may disagree when an injection produces no observable change. For example an always-on server running at night is expected. Stuck detection requires two readings. When simulation stops the last readings remain visible with their timestamps.

## Verification

Eight pytest tests passed. The frontend build passed. A headless Edge walkthrough on temporary SQLite verified the forecast chart, XGBoost selection, excessive power injection, live classification, filtering and sign-out. The existing Starlette HTTPX deprecation warning and Vite bundle size warning remain.
