# Data provenance

[UCI Appliances Energy Prediction](https://archive.ics.uci.edu/dataset/374/appliances+energy+prediction) by Luis Candanedo, DOI 10.24432/C5VC8G, CC BY 4.0. The original archive is datasets/raw/uci374.zip. Extracted CSV SHA-256 is 2820BF712AD0275CB18B85A05250926100D8E65EBB9F4D2D016CA91EA152A25D.

The CSV contains 19,735 rows and 29 columns including date. It spans January 11, 2016 at 17:00 through May 27 at 18:00. No missing values or duplicate rows were found. Appliances and lights are Wh per ten-minute interval. See reports/inspection.txt for all columns, units, types and descriptive statistics.

Download with the README command or use Download on the UCI page, extract the CSV and import it into an empty raw location with

```powershell
.\.venv\Scripts\python.exe scripts\dataset.py "C:\Downloads\energydata_complete.csv"
```

Existing files are protected against replacement. Run without arguments to inspect the existing CSV. Keep the residential data separate from academic telemetry. The standalone week.csv uses seed 42, independent identifiers, five-minute intervals and three classroom devices. It contains 6,048 synthetic records. Live simulation uses five-second intervals. Both synthetic sources use kWh for interval energy.

## Independent transfer and stress experiments

[UCI 235](https://doi.org/10.24432/C58K54) by Hebrail and Berard, CC BY 4.0, is distributed separately from UCI 374. The original archive hash is 9f84b46ade8a2d8e1286ec4b2b6c2987a45a755c59f263be3b3b3d10dfbda3ff. The transfer check aggregates complete ten-minute bins of minute-average whole-house power and excludes examples with missing required lag values. The external target differs from appliance energy. Lighting is unavailable and passed as missing. No UCI 235 labels are used for fitting.

The stress check perturbs the last week of the synthetic detector features. It does not insert records into either UCI file. Reproducible settings are in machine_learning/evaluation/validate.py. Scores and class-specific results are in reports/validation.json.
