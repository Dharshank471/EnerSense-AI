import logging, random, asyncio, time
from threading import Event, Thread, RLock
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
)
from sqlalchemy import select, func
from sqlalchemy.orm import joinedload
from iot_simulator.generator import environment, sample
from ..database import Session, database
from ..models import Device, Room, Sensor, Reading, Energy, Fault, Alert, now
from ..security import allow, user, resolve
from ..schemas import Injection
from .artifacts import results
from .campus import save_forecasts
from machine_learning.fault_detection.features import classify, features, FEATURES

# Injection commands are simulator inputs. Detected events must never be fed back.
DETECTED = "Detected: "


def record_detection(db, opened, device_id, label):
    prior = opened.get(device_id)
    if prior:
        if prior.kind == DETECTED + label:
            return
        prior.active = False
    if label == "Normal":
        return
    event = Fault(device_id=device_id, kind=DETECTED + label)
    db.add(event)
    db.flush()
    alert = Alert(fault_id=event.id, message=label)
    db.add(alert)
    db.flush()
    from ..models import Ticket

    db.add(Ticket(alert_id=alert.id, status="Open"))


live = APIRouter()
control = allow("Building Manager", "Maintenance Engineer")


def active(db):
    return db.scalars(
        select(Fault).filter_by(active=True).where(~Fault.kind.startswith(DETECTED))
    ).all()


def latest(db):
    ids = select(func.max(Reading.id)).group_by(Reading.device_id)
    return db.scalars(select(Reading).where(Reading.id.in_(ids))).all()


class Simulator:
    def __init__(self):
        self.lock = RLock()
        self.done = Event()
        self.thread = None
        self.error = False

    def running(self):
        return bool(self.thread and self.thread.is_alive())

    def start(self):
        with self.lock:
            if not self.running():
                self.done.clear()
                self.error = False
                self.thread = Thread(target=self.run, daemon=True)
                self.thread.start()

    def stop(self):
        with self.lock:
            self.done.set()
            if self.thread:
                self.thread.join()

    def run(self):
        last = time.monotonic()
        while not self.done.wait(max(0, last + 5 - time.monotonic())):
            tick = time.monotonic()
            try:
                self.tick(tick - last)
            except Exception:
                logging.exception("Simulation failed")
                self.error = True
                break
            last = tick

    def tick(self, seconds):
        with Session() as db:
            t = now()
            env = {}
            faults = {f.device_id: f.kind for f in active(db)}

            try:
                detector = results()["detector"]
                if detector["features"] != FEATURES:
                    raise ValueError("Model feature mismatch")
                tree = detector["tree"]
            except (HTTPException, KeyError, ValueError):
                logging.warning("Detector unavailable, storing measurements only")
                tree = None
            previous = {r.device_id: r for r in latest(db)}
            opened = {
                f.device_id: f
                for f in db.scalars(
                    select(Fault)
                    .filter_by(active=True)
                    .where(Fault.kind.startswith(DETECTED))
                )
            }
            rows = []
            for s in db.scalars(
                select(Sensor).options(
                    joinedload(Sensor.device)
                    .joinedload(Device.room)
                    .joinedload(Room.floor)
                )
            ):
                d = s.device
                r = d.room
                if r.id not in env:
                    env[r.id] = environment(t, r.name, random)
                old = previous.get(d.id)
                values = (
                    {
                        k: getattr(old, k)
                        for k in (
                            "voltage",
                            "current",
                            "power_factor",
                            "power_kw",
                            "temperature",
                            "humidity",
                            "occupancy",
                            "source",
                        )
                    }
                    if old
                    else None
                )
                data = sample(
                    d.kind,
                    d.watts,
                    env[r.id],
                    seconds,
                    random,
                    faults.get(d.id),
                    values,
                )
                if tree:
                    vector = features(t, d.kind, d.watts, r.name, data, values)
                    record_detection(db, opened, d.id, classify(tree, vector))
                rows.append(
                    Reading(
                        timestamp=t,
                        sensor_id=s.id,
                        device_id=d.id,
                        building_id=r.floor.building_id,
                        room_id=r.id,
                        **data,
                    )
                )
            save_forecasts(db, rows, t)
            db.add_all(rows)
            db.flush()
            db.add_all([Energy(reading_id=r.id, kwh=r.energy_kwh) for r in rows])
            db.commit()


sim = Simulator()


@live.post("/simulator/start")
def start(_=Depends(control)):
    sim.start()
    return {"running": True}


@live.post("/simulator/stop")
def stop(_=Depends(control)):
    sim.stop()
    return {"running": False}


@live.get("/simulator/status")
def status(db=Depends(database), _=Depends(user)):
    return dict(
        running=sim.running(), error=sim.error, faults=active(db), source="simulated"
    )


@live.get("/sensors/latest")
def readings(db=Depends(database), _=Depends(user)):
    return latest(db)


@live.get("/sensors/history")
def history(
    device_id: int | None = None,
    limit: int = Query(100, ge=1, le=5000),
    db=Depends(database),
    _=Depends(user),
):
    q = select(Reading).order_by(Reading.id.desc())
    if device_id:
        q = q.filter_by(device_id=device_id)
    return db.scalars(q.limit(limit)).all()


@live.post("/simulator/inject-fault")
def inject(data: Injection, db=Depends(database), _=Depends(control)):
    with sim.lock:
        d = db.get(Device, data.device_id)
        if not d:
            raise HTTPException(404, "Unknown device")
        if data.kind == "AC malfunction" and d.kind != "AC":
            raise HTTPException(422, "Select an AC")
        for f in active(db):
            if f.device_id == d.id:
                f.active = False
        f = Fault(**data.model_dump())
        db.add(f)
        db.flush()

        db.commit()
        return f


@live.post("/simulator/restore")
def restore(device_id: int | None = None, db=Depends(database), _=Depends(control)):
    with sim.lock:
        for f in active(db):
            if device_id is None or f.device_id == device_id:
                f.active = False
        db.commit()
    return {"ok": True}


@live.websocket("/ws")
async def updates(ws: WebSocket):
    await ws.accept()
    try:
        token = await asyncio.wait_for(ws.receive_text(), 10)
        while True:
            with Session() as db:
                resolve(db, token)
                payload = [
                    dict(
                        device_id=r.device_id,
                        power_kw=r.power_kw,
                        status=r.status,
                        timestamp=r.timestamp.isoformat() + "Z",
                        source=r.source,
                    )
                    for r in latest(db)
                ]
            await ws.send_json(payload)
            await asyncio.sleep(5)
    except (HTTPException, asyncio.TimeoutError):
        await ws.close(1008)
    except (WebSocketDisconnect, RuntimeError):
        pass
