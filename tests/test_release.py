from datetime import datetime, timedelta
from types import SimpleNamespace
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
import pytest


def test_campus_prior_and_gaps(tmp_path):
    from backend.app.database import Base
    from backend.app.models import Building
    from backend.app.services.campus import save_forecasts, campus
    from scripts.backup import backup

    path = tmp_path / "check.db"
    engine = create_engine("sqlite:///" + str(path))
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(Building(id=1, name="Demo"))
        db.flush()
        for sec, kw in [(0, 2), (5, 4), (30, 8)]:
            save_forecasts(
                db,
                [SimpleNamespace(source="simulated", building_id=1, power_kw=kw)],
                datetime(2026, 1, 1) + timedelta(seconds=sec),
            )
            db.commit()
            r = campus(db)[0]
            if sec == 5:
                assert r["kw"] == pytest.approx(3.3)
                assert r["mae"] == pytest.approx(2)
        assert r["kw"] == pytest.approx(8)
        assert r["scored"] == 1
    engine.dispose()
    assert backup(path, tmp_path / "backups").exists()


def test_meter_validation():
    from backend.app.routes.meters import analyze

    for value in ["-1", "nan", "inf", "invalid"]:
        with pytest.raises(ValueError):
            analyze(
                f"timestamp,power_kw\n2026-01-01T00:00Z,{value}\n2026-01-01T00:05Z,1".encode()
            )
    with pytest.raises(ValueError):
        analyze(b"timestamp,power_kw\n2026-01-01T00:00Z,2\n2026-01-01T00:00Z,3")


def test_throttle():
    from backend.app.security import login_limit
    from fastapi import HTTPException

    req = SimpleNamespace(client=SimpleNamespace(host="unit-test"))
    for _ in range(20):
        login_limit(req)
    with pytest.raises(HTTPException) as exc:
        login_limit(req)
    assert exc.value.status_code == 429
