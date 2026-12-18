"""Authenticated reporting for the UCI residential dataset only."""

import hashlib
import io
import json
from threading import Lock

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select

from ..config import ROOT
from ..database import database
from ..models import Dataset, Pipeline
from ..security import allow, user

router = APIRouter(prefix="/engineering", tags=["Data engineering"])
pipeline_lock = Lock()


def latest_report(folder, completed, sha):
    paths = [folder / "manifest.json", *folder.glob("run-*/manifest.json")]
    reports = []
    for path in paths:
        try:
            report = json.loads(path.read_text(encoding="utf-8"))
            if report["sha256"] == sha and report["run_id"] in completed:
                reports.append(
                    {
                        k: report[k]
                        for k in ("run_id", "warmup", "splits", "step_minutes")
                    }
                )
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return max(reports, key=lambda r: r["run_id"], default=None)


@router.get("")
def dashboard(db=Depends(database), _=Depends(user)):
    from data_engineering.pipelines.uci import RAW, SHA
    import pandas as pd

    runs = db.scalars(
        select(Pipeline)
        .join(Dataset)
        .where(Dataset.source == SHA)
        .order_by(Pipeline.id.desc())
    ).all()
    report = latest_report(
        ROOT / "datasets/processed/uci374",
        {r.id for r in runs if r.status == "completed"},
        SHA,
    )
    result = dict(
        report=report,
        runs=[
            dict(
                id=r.id,
                status=r.status,
                started=r.created_at.isoformat() + "Z",
                finished=r.updated_at.isoformat() + "Z"
                if r.status != "running"
                else None,
            )
            for r in runs
        ],
        raw=None,
    )
    try:
        raw = (ROOT / RAW).read_bytes()
    except OSError:
        return dict(
            result,
            issue="Cannot read the UCI CSV. Check datasets/raw or run scripts/dataset.py --download.",
        )
    if hashlib.sha256(raw).hexdigest() != SHA:
        return dict(
            result,
            issue="Source checksum mismatch. Restore the original UCI 374 CSV before running.",
        )
    frame = pd.read_csv(io.BytesIO(raw), parse_dates=["date"])
    series = frame.set_index("date").Appliances.resample("D")
    daily = [
        dict(
            date=str(day.date()), kWh=round(float(total) / 1000, 3), samples=int(count)
        )
        for day, total, count in zip(series.sum().index, series.sum(), series.count())
    ]
    result["raw"] = dict(
        rows=len(frame),
        columns=len(frame.columns),
        missing=int(frame.isna().sum().sum()),
        duplicates=int(frame.duplicated().sum()),
        gaps=int(frame.date.diff().iloc[1:].ne(pd.Timedelta(minutes=10)).sum()),
        daily=daily,
        preview=json.loads(frame.head(10).to_json(orient="records", date_format="iso")),
    )
    return result


@router.post("/run")
def execute(_=Depends(allow())):
    from data_engineering.pipelines.uci import run

    if not pipeline_lock.acquire(blocking=False):
        raise HTTPException(409, "A pipeline run is already in progress.")
    try:
        return {"run_id": run(ROOT)["run_id"]}
    except OSError as exc:
        raise HTTPException(
            409,
            "Check read access to the UCI source and write access to datasets/processed.",
        ) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    finally:
        pipeline_lock.release()
