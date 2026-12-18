# EnerSense AI | Demonstration and viva guide

## Five-minute demonstration

1. **First minute.** Open Dashboard and explain the academic simulator. Start sampling and show one device reading with voltage, current and power factor.
2. **Second minute.** Open Data Engineering. Identify the separate UCI residential dataset. Show gaps, duplicates and the chronological split. Refresh if needed. Preprocessing does not retrain the models.
3. **Third minute.** Open Energy Forecast. Switch between the previous interval and XGBoost correction. Compare the errors and point out a missed peak.
4. **Fourth minute.** Inject excessive consumption into an AC. Wait for the next sample, then open Fault Detection and claim the ticket in Maintenance.
5. **Final minute.** Restore the device while simulation continues. Wait for a clear measurement, resolve the ticket and download the Excel or PDF report.

## Likely viva questions

**Why does the project use two datasets?** The UCI home supplies measured appliance consumption. It lacks labelled campus device faults. The simulator supplies controlled fault examples. Their populations, time intervals and intended uses differ.

**How is energy calculated?** Active power in kW is voltage times current times power factor divided by 1,000. Multiply by elapsed hours for kWh. A 1.8 kW AC operating for five seconds consumes 0.0025 kWh, or 2.5 Wh.

**How did you guard against leakage?** We use earlier observations to build lag and rolling features and keep time order during splitting. The classifier cannot see the injected label. We acknowledge that the test period was examined before the final optimization.

**Why use a correction model?** Adjacent readings often resemble one another. Forecasting the change preserves this useful baseline and lets the trees learn when a correction is helpful. Validation MAE selected the tree depth.

**What do the metrics mean?** MAE averages absolute errors in Wh. RMSE penalizes large misses more strongly. R² compares squared errors to the evaluation-period mean. Negative R² means the model performed worse than that reference.

**Does perfect synthetic accuracy transfer to real buildings?** No. The simulated signatures are very regular. Physical validation needs independent sensor traces, maintenance records, noise tests, false alarms per device-day and time to detection.

**Why might a nighttime injection show no detection?** It forces a load on. If the device is scheduled to operate, there may be no off-schedule evidence. A stuck sensor also needs a previous reading.

**Why separate signal clearance and resolution?** A normal sample indicates the condition has ended. The ticket records responsibility and human review. Repeated samples during the same episode do not create additional tickets.

**Where are results stored?** SQLite holds accounts, inventory, readings, runs, alerts and tickets. Versioned source code regenerates the model files, evaluation JSON and prediction CSV. Model metrics remain file-backed.

**How would this work with physical devices?** Replace the simulator with an authenticated ingestion adapter, map device identifiers, validate units and timestamps, calibrate sensors and test models in observation mode before enabling interventions.

## Additional viva questions

**Why did performance change on UCI 235?** The frozen model saw whole-house consumption in another home and had no lighting channel. The previous value achieved 45.04 Wh MAE versus 50.26 Wh for the correction. The experiment does not isolate the individual causes.

**How realistic is the fault score?** Accuracy dropped to 80.38 percent under perturbed held-out features. False positives occurred in 3.97 percent of normal examples. Field accuracy remains unknown.

**How do campus forecasts work?** They combine 65 percent of the current load and 35 percent of the last estimate. After a gap, the next estimate starts with the measured load. The residential model never trains on simulated campus readings.
