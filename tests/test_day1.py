import os, tempfile, time, secrets
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

temp = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = "sqlite:///" + str(Path(temp.name) / "test.db")
from backend.app.main import app, engine
from backend.app.schemas import Injection
from backend.app.services import sim
from typing import get_args

base = "/api/v1/"


def test_day_one(tmp_path, monkeypatch):
    credentials = dict(username="admin", password=secrets.token_hex(12))
    with TestClient(app) as c:
        assert len(inspect(engine).get_table_names()) == 16
        with engine.connect() as conn:
            assert conn.scalar(text("pragma foreign_keys")) == 1
        assert c.get("/health").json()["status"] == "ok"
        assert c.get(base + "ml/forecast").status_code in (401, 403)
        assert c.get(base + "devices").status_code in (401, 403)
        assert c.post(base + "auth/setup", json=credentials).is_success
        assert c.post(base + "auth/setup", json=credentials).status_code == 409
        assert (
            c.post(
                base + "auth/login", json=dict(credentials, password="wrong")
            ).status_code
            == 401
        )
        token = c.post(base + "auth/login", json=credentials).json()["token"]
        c.headers["Authorization"] = "Bearer " + token
        report = c.get(base + "ml/forecast").json()
        assert report["selected"] == min(
            report["validation"], key=lambda k: report["validation"][k]["mae"]
        )
        assert len(report["replay"]) == 144
        assert c.get(base + "ml/detections").json()["rows"] == []
        from backend.app.routes import engineering
        from data_engineering.pipelines.uci import RAW, ROOT
        import shutil

        monkeypatch.setattr(engineering, "ROOT", tmp_path)
        endpoint = base + "engineering"
        assert c.get(endpoint).json()["raw"] is None
        (tmp_path / RAW).parent.mkdir(parents=True)
        shutil.copyfile(ROOT / RAW, tmp_path / RAW)
        assert c.get(endpoint).json()["report"] is None
        with engineering.pipeline_lock:
            assert c.post(endpoint + "/run").status_code == 409
        rid = c.post(endpoint + "/run").json()["run_id"]
        result = c.get(endpoint).json()
        assert result["raw"]["rows"] == 19735
        assert sum(d["samples"] for d in result["raw"]["daily"]) == 19735
        assert result["report"]["run_id"] == rid
        assert result["report"]["splits"]["train"]["rows"] == 13713
        assert result["runs"][0]["status"] == "completed"
        assert c.get(base + "ml/validation").json()["transfer"]["used"] == 203291
        assert c.get(base + "ml/campus").json() == []
        meter = {
            "file": (
                "meter.csv",
                b"""timestamp,power_kw
2026-01-01T00:00:00Z,2
2026-01-01T00:30:00Z,3
""",
            )
        }
        assert c.post(base + "meters/analyze", files=meter).json()["energy"] == 1
        assert len(c.get(base + "rooms").json()) == 9
        devices = c.get(base + "devices").json()
        ac = next(d["id"] for d in devices if d["kind"] == "AC")
        assert c.post(base + "buildings", json={"name": "Annex"}).is_success
        assert (
            c.post(
                base + "floors", json={"name": "Invalid", "building_id": 999}
            ).status_code
            == 409
        )
        assert c.post(base + "simulator/start").is_success
        time.sleep(5.6)
        assert c.post(base + "simulator/stop").is_success
        rows = c.get(base + "sensors/latest").json()
        assert len(rows) == len(devices)
        pred = c.get(base + "ml/campus").json()[0]
        assert pred["kw"] == pytest.approx(sum(r["power_kw"] for r in rows))
        assert pred["wh"] == pytest.approx(pred["kw"] * 5 / 3.6)
        for r in rows:
            assert r["source"] == "simulated"
            assert r["power_kw"] == pytest.approx(
                r["voltage"] * r["current"] * r["power_factor"] / 1000
            )
        with c.websocket_connect(base + "ws") as ws:
            ws.send_text(token)
            assert len(ws.receive_json()) == len(rows)
        with c.websocket_connect(base + "dashboard/live") as ws:
            ws.send_text(token)
            snapshot = ws.receive_json()
            assert len(snapshot["latest"]) == len(devices)
            assert len(snapshot["history"]) == 1
            assert snapshot["history"][0]["power_kw"] == pytest.approx(
                sum(r["power_kw"] for r in rows)
            )
        for fault in get_args(Injection.model_fields["kind"].annotation):
            assert c.post(
                base + "simulator/inject-fault", json=dict(kind=fault, device_id=ac)
            ).is_success
            sim.tick(5)
            row = c.get(base + f"sensors/history?device_id={ac}").json()[0]
            assert row["status"] == fault
            detected = next(
                r for r in c.get(base + "ml/detections").json()["rows"] if r["id"] == ac
            )
            if fault != "Unexpected nighttime usage":
                assert detected["label"] == fault
            assert row["energy_kwh"] == pytest.approx(row["power_kw"] * 5 / 3600)
            assert c.post(base + "simulator/restore").is_success
        queue = base + "maintenance"
        incidents = c.get(queue).json()
        ticket = incidents[0]
        assert ticket["issue"] == "High temperature" and ticket["active"]
        url = queue + "/" + str(ticket["id"])
        assert c.post(url + "/claim").is_success
        assert c.post(url + "/claim").status_code == 409
        assert c.post(url + "/resolve").status_code == 409
        sim.tick(5)
        engineer = dict(username="maintainer", password=secrets.token_hex(12))
        assert c.post(
            base + "users", json=dict(engineer, role="Maintenance Engineer")
        ).is_success
        employee = c.post(base + "auth/login", json=engineer).json()["token"]
        auth = {"Authorization": "Bearer " + employee}
        assert c.post(url + "/resolve", headers=auth).status_code == 409
        assert c.post(url + "/resolve").is_success
        assert c.post(queue + "/1/claim", headers=auth).is_success
        assert c.post(queue + "/1/resolve", headers=auth).is_success
        assert c.post(
            base + "simulator/inject-fault",
            json={"device_id": ac, "kind": "Offline sensor"},
        ).is_success
        sim.tick(5)
        sim.tick(5)
        assert len(c.get(queue).json()) == len(incidents) + 1
        assert c.post(base + "simulator/restore").is_success
        sim.tick(5)
        assert c.get(base + "dashboard/summary").json()["faults"] == 0
        from openpyxl import load_workbook
        from io import BytesIO

        book = load_workbook(BytesIO(c.get(base + "reports/xlsx").content))
        assert book["Simulated incidents"]["H3"].value == "Resolved"
        assert c.get(base + "reports/pdf").content.startswith(b"%PDF")
        viewer = dict(credentials, username="reader")
        assert c.post(base + "users", json=dict(viewer, role="Viewer")).is_success
        assert c.post(base + "auth/logout").is_success
        assert c.get(base + "rooms").status_code == 401
        c.headers["Authorization"] = (
            "Bearer " + c.post(base + "auth/login", json=viewer).json()["token"]
        )
        assert c.get(endpoint).is_success
        assert c.post(base + "meters/analyze", files=meter).status_code == 403
        assert c.post(queue + "/1/claim").status_code == 403
        assert c.post(endpoint + "/run").status_code == 403
        assert c.post(base + "simulator/start").status_code == 403
        assert c.post(
            base + "auth/password",
            json=dict(current=viewer["password"], password=secrets.token_hex(16)),
        ).is_success
        assert c.get(base + "rooms").status_code == 401
    engine.dispose()
    with TestClient(app) as c:
        c.headers["Authorization"] = (
            "Bearer " + c.post(base + "auth/login", json=credentials).json()["token"]
        )
        assert c.get(queue).json()[1]["status"] == "Resolved"
        s = c.get(base + "dashboard/summary").json()
        assert (
            s["buildings"] == 2
            and s["readings"] == 11 * len(devices)
            and s["energy_kwh"] > 0
        )
    engine.dispose()
    temp.cleanup()
