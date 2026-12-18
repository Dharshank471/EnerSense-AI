"""Run from the repository root with python -m data_engineering.pipelines.uci."""

import hashlib, json, io
from filecmp import cmp
from pathlib import Path
from tempfile import TemporaryDirectory, mkdtemp
from shutil import copyfile
import numpy as np
import pandas as pd
from sqlalchemy import select
from backend.app.config import ROOT
from backend.app.database import Session, engine, Base
from backend.app.models import Dataset, Pipeline

RAW = Path("datasets/raw/energydata_complete.csv")
SHA = "2820bf712ad0275cb18b85a05250926100d8e65ebb9f4d2d016ca91ea152a25d"


def validate(frame):
    df = frame.copy()
    df["date"] = pd.to_datetime(df.date, errors="raise")
    if df.isna().any().any() or df.date.duplicated().any():
        raise ValueError("Missing values or duplicate timestamps")
    df = df.sort_values("date").set_index("date")
    if not df.index.to_series().diff().iloc[1:].eq(pd.Timedelta(minutes=10)).all():
        raise ValueError("Missing or irregular ten-minute interval")
    if not np.isfinite(df.to_numpy(dtype=float)).all() or (df.Appliances < 0).any():
        raise ValueError("Invalid measurements")
    return df


def transform(df):
    # Each row predicts the target timestamp using only previous intervals.
    y = df.Appliances
    x = df.drop(columns=["rv1", "rv2"]).shift(1).add_suffix("_lag1")
    x["hour"] = df.index.hour
    x["weekday"] = df.index.day_of_week
    x["weekend"] = (x.weekday >= 5).astype(int)
    x["Wh_lag6"] = y.shift(6)
    x["Wh_lag144"] = y.shift(144)
    x["Wh_mean6"] = y.shift(1).rolling(6).mean()
    x["target_Wh"] = y
    return x.iloc[144:]


def publish(staged, dest, report):
    """Reuse identical outputs and avoid overwriting changed or locked CSVs."""
    files = sorted(staged.glob("*.csv"))
    manifest = staged / "manifest.json"

    def write_manifest(folder):
        report["output_dir"] = str(folder)
        manifest.write_text(json.dumps(report, indent=2), encoding="utf-8")

    try:
        existing = [file for file in files if (dest / file.name).exists()]
        if all(cmp(file, dest / file.name, shallow=False) for file in existing):
            for file in files:
                if file not in existing:
                    copyfile(file, dest / file.name)
            write_manifest(dest)
            manifest.replace(dest / manifest.name)
            return
    except PermissionError:
        # A Windows application may hold an exclusive handle on any output.
        pass

    folder = Path(mkdtemp(prefix=f"run-{report['run_id']}-", dir=dest))
    for file in files:
        copyfile(file, folder / file.name)
    write_manifest(folder)
    copyfile(manifest, folder / manifest.name)


def run(root=ROOT):
    raw = (root / RAW).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SHA:
        raise ValueError("Expected the original UCI 374 CSV. Check source and hash.")
    Base.metadata.create_all(engine)
    with Session() as db:
        dataset = db.scalar(select(Dataset).filter_by(source=digest))
        if dataset is None:
            dataset = Dataset(
                name="UCI 374 Appliances Energy Prediction",
                source=digest,
                path=RAW.as_posix(),
            )
            db.add(dataset)
            db.flush()
        job = Pipeline(dataset_id=dataset.id, status="running")
        db.add(job)
        db.commit()
        try:
            clean = validate(pd.read_csv(io.BytesIO(raw)))
            features = transform(clean)
            n = len(features)
            report = dict(
                run_id=job.id,
                sha256=digest,
                raw_rows=len(clean),
                warmup=144,
                step_minutes=10,
                splits={},
            )
            dest = root / "datasets/processed/uci374"
            dest.mkdir(parents=True, exist_ok=True)
            with TemporaryDirectory(dir=dest) as tmp:
                clean.to_csv(Path(tmp) / "clean.csv")
                for name, part in zip(
                    ["train", "validation", "test"],
                    [
                        features.iloc[: 7 * n // 10],
                        features.iloc[7 * n // 10 : 85 * n // 100],
                        features.iloc[85 * n // 100 :],
                    ],
                ):
                    part.to_csv(Path(tmp) / (name + ".csv"))
                    stats = dict(
                        rows=len(part),
                        start=str(part.index.min()),
                        end=str(part.index.max()),
                    )
                    if name == "validation":
                        stats["mae_Wh"] = {
                            k: float((part.target_Wh - part[k]).abs().mean())
                            for k in ["Appliances_lag1", "Wh_lag144"]
                        }
                    report["splits"][name] = stats
                publish(Path(tmp), dest, report)
            job.status = "completed"
            db.commit()
            return report
        except Exception:
            db.rollback()
            job.status = "failed"
            db.commit()
            raise


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
