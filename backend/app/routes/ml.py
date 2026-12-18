"""Offline UCI forecasts and measurement-based simulated device diagnostics."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import aliased, joinedload
from machine_learning.fault_detection.features import classify, features, FEATURES
from ..services.artifacts import results
from ..database import database
from ..models import Device, Reading, Room
from ..security import user
from ..services import latest
from ..services.campus import campus
from ..config import ROOT
import json, hashlib

router = APIRouter(prefix="/ml", tags=["Models"], dependencies=[Depends(user)])


@router.get("/campus")
def live_forecast(db=Depends(database)):
    return campus(db)


@router.get("/validation")
def validation():
    try:
        report = json.loads((ROOT / "reports/validation.json").read_text())
        if (
            report["artifact"]
            == hashlib.sha256(
                (ROOT / "machine_learning/trained_models/results.json").read_bytes()
            ).hexdigest()
        ):
            return report
    except (OSError, KeyError, ValueError):
        pass
    raise HTTPException(
        503, "Rebuild validation with python -m machine_learning.evaluation.validate."
    )


@router.get("/forecast")
def forecast():
    data = results()
    return dict(trained=data["trained"], **data["forecast"])


@router.get("/detections")
def detections(db=Depends(database)):
    detector = results()["detector"]
    if detector["features"] != FEATURES:
        raise HTTPException(503, "Rebuild the detector after feature changes.")
    current = latest(db)
    # Find the preceding reading per device, including devices added mid-run.
    before = {}
    if current:
        anchor = aliased(Reading)
        previous_ids = (
            select(func.max(Reading.id))
            .join(anchor, anchor.device_id == Reading.device_id)
            .where(anchor.id.in_([r.id for r in current]), Reading.id < anchor.id)
            .group_by(Reading.device_id)
        )
        before = {
            r.device_id: r
            for r in db.scalars(select(Reading).where(Reading.id.in_(previous_ids)))
        }
    devices = {
        d.id: d
        for d in db.scalars(
            select(Device).options(joinedload(Device.room).joinedload(Room.floor))
        )
    }
    rows = []
    for r in current:
        d = devices[r.device_id]
        old = before.get(d.id)
        values = features(
            r.timestamp,
            d.kind,
            d.watts,
            d.room.name,
            vars(r),
            vars(old) if old else None,
        )
        label = classify(detector["tree"], values)
        rows.append(
            dict(
                id=d.id,
                name=d.name,
                room=d.room.name,
                floor=d.room.floor.name,
                timestamp=r.timestamp.isoformat() + "Z",
                label=label,
                power_kw=r.power_kw,
                temperature=r.temperature,
                voltage=r.voltage,
            )
        )
    return dict(
        rows=sorted(rows, key=lambda r: (r["label"] == "Normal", r["id"])),
        metrics=detector["metrics"],
        train_rows=detector["train_rows"],
        test_rows=detector["test_rows"],
    )
