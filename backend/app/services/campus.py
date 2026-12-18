"""Causal, five-second campus load forecasting; no residential training data."""

from collections import defaultdict
from datetime import timedelta
from sqlalchemy import select, func
from ..models import Dataset, Pipeline, Prediction, Metric, Building

SOURCE = "campus-simulated-ewma-v1"
STEP = 5
ALPHA = 0.65


def save_forecasts(db, rows, t):
    loads = defaultdict(float)
    for row in rows:
        if row.source == "simulated":
            loads[row.building_id] += row.power_kw
    if not loads:
        return
    source = db.scalar(select(Dataset).filter_by(source=SOURCE))
    if source is None:
        source = Dataset(
            name="Campus simulator · 5 seconds",
            source=SOURCE,
            path="db://sensor_readings",
        )
        db.add(source)
        db.flush()
    run = Pipeline(dataset_id=source.id, status="completed")
    db.add(run)
    db.flush()
    for building, kw in loads.items():
        previous = db.scalar(
            select(Prediction)
            .join(Pipeline)
            .where(
                Pipeline.dataset_id == source.id,
                Prediction.building_id == building,
                Prediction.target_time.between(
                    t - timedelta(seconds=2), t + timedelta(seconds=2)
                ),
            )
            .order_by(Prediction.id.desc())
            .limit(1)
        )
        estimate = kw
        if previous:
            prior = previous.kwh * 3600 / STEP
            estimate = ALPHA * kw + (1 - ALPHA) * prior
            db.add(
                Metric(
                    run_id=previous.run_id,
                    model=SOURCE,
                    name=f"absolute_kw_{building}",
                    value=abs(kw - prior),
                )
            )
        db.add(
            Prediction(
                run_id=run.id,
                building_id=building,
                target_time=t + timedelta(seconds=STEP),
                kwh=estimate * STEP / 3600,
            )
        )


def campus(db):
    results = []
    for building in db.scalars(select(Building).order_by(Building.id)):
        recent = db.scalars(
            select(Prediction)
            .join(Pipeline)
            .join(Dataset)
            .where(Dataset.source == SOURCE, Prediction.building_id == building.id)
            .order_by(Prediction.id.desc())
            .limit(60)
        ).all()
        if not recent:
            continue
        mae, n = db.execute(
            select(func.avg(Metric.value), func.count(Metric.id)).where(
                Metric.run_id.in_([p.run_id for p in recent]),
                Metric.model == SOURCE,
                Metric.name == f"absolute_kw_{building.id}",
            )
        ).one()
        p = recent[0]
        results.append(
            dict(
                id=building.id,
                name=building.name,
                target=p.target_time.isoformat() + "Z",
                kw=p.kwh * 3600 / STEP,
                wh=p.kwh * 1000,
                mae=mae,
                scored=n,
            )
        )
    return results
