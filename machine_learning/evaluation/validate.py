"""Evaluate the locked model on an external household and stress the detector."""

from zipfile import ZipFile
import hashlib, json, urllib.request
import numpy as np
import pandas as pd
from sklearn.metrics import classification_report
from machine_learning.train import ROOT, OUT, scores, joblib
from machine_learning.fault_detection.features import classify

URL = "https://archive.ics.uci.edu/static/public/235/individual+household+electric+power+consumption.zip"
SHA = "9f84b46ade8a2d8e1286ec4b2b6c2987a45a755c59f263be3b3b3d10dfbda3ff"


def transfer():
    path = ROOT / "datasets/raw/uci235.zip"
    if not path.exists():
        with urllib.request.urlopen(URL, timeout=120) as response:
            archive = response.read()
        if hashlib.sha256(archive).hexdigest() != SHA:
            raise ValueError("Invalid UCI archive")
        with path.open("xb") as stream:
            stream.write(archive)
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected UCI archive")
    with ZipFile(path) as z, z.open("household_power_consumption.txt") as f:
        df = pd.read_csv(f, sep=";", usecols=[0, 1, 2], na_values="?")
    idx = pd.to_datetime(df.Date + " " + df.Time, format="%d/%m/%Y %H:%M:%S")
    if idx.duplicated().any():
        raise ValueError("Duplicate minutes")
    # One-minute average kW converted to Wh. Only complete intervals.
    series = pd.Series(df.Global_active_power.to_numpy(), index=idx)
    y = series.resample("10min").sum(min_count=10) * 1000 / 60
    x = pd.DataFrame(
        dict(
            Appliances_lag1=y.shift(),
            Wh_mean6=y.shift().rolling(6).mean(),
            Wh_lag6=y.shift(6),
            Wh_lag144=y.shift(144),
            hour=y.index.hour,
            weekday=y.index.day_of_week,
        )
    )
    keep = x.notna().all(axis=1) & y.notna()
    x = x.loc[keep].copy()
    x["lights_lag1"] = np.nan
    bundle = joblib.load(OUT / "correction.joblib")
    pred = (x.Appliances_lag1 + bundle["model"].predict(x[bundle["features"]])).clip(
        lower=0
    )
    return dict(
        archive=SHA,
        minutes=len(idx),
        intervals=len(y),
        used=len(x),
        start=str(x.index.min()),
        end=str(x.index.max()),
        baseline=scores(y.loc[keep], x.Appliances_lag1),
        correction=scores(y.loc[keep], pred),
    )


def stress():
    rng = np.random.default_rng(202612)
    model = json.loads((OUT / "results.json").read_text())["detector"]
    src = pd.read_csv(ROOT / "datasets/simulated/fault_examples.csv")
    df = src.loc[src.timestamp >= "2026-01-26"].copy()
    n = len(df)
    # Lower severity and noisy measurements with occasional telemetry artifacts.
    df["temperature_c"] += rng.normal(0, 3, n) - rng.uniform(0, 7, n) * (
        df.temperature_c > 40
    )
    df["rated_fraction"] *= rng.uniform(0.7, 1.15, n)
    df["voltage_v"] = np.maximum(0, df.voltage_v + rng.normal(0, 8, n))
    df.loc[rng.random(n) < 0.04, "repeated"] = 1
    df.loc[rng.random(n) < 0.09, "unscheduled_load"] = 0
    pred = [classify(model["tree"], row) for row in df[model["features"]].values]
    metrics = classification_report(df.label, pred, output_dict=True, zero_division=0)
    normal = df.label == "Normal"
    return dict(
        rows=n,
        accuracy=metrics["accuracy"],
        macro_f1=metrics["macro avg"]["f1-score"],
        false_positive_rate=float((np.array(pred)[normal] != "Normal").mean()),
        classes=metrics,
    )


if __name__ == "__main__":
    results = dict(
        transfer=transfer(),
        stress=stress(),
        artifact=hashlib.sha256((OUT / "results.json").read_bytes()).hexdigest(),
    )
    (ROOT / "reports/validation.json").write_text(json.dumps(results, indent=2))
    print(
        results["transfer"],
        results["stress"]["accuracy"],
        results["stress"]["false_positive_rate"],
    )
