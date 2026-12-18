import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from starlette.concurrency import run_in_threadpool

from .config import TEAM, TITLE
from .database import Base, Session, database, engine
from .models import Building, Device, Energy, Fault, Floor, Reading, Room, seed
from .routes import inventory
from .routes.meters import router as meters
from .routes.operations import router as operations
from .routes.ml import router as ml
from .routes.engineering import router as engineering
from .schemas import Summary
from .security import auth, resolve, user
from .services.campus import campus
from .services import DETECTED, latest, live, sim, status

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app):
    Base.metadata.create_all(engine)
    with Session() as db:
        seed(db)
    logging.info("EnerSense AI ready")
    yield
    sim.stop()


app = FastAPI(title="EnerSense AI", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return JSONResponse(
        {"detail": "Duplicate name, invalid parent or linked records"}, 409
    )


@app.exception_handler(Exception)
async def error(request, exc):
    logging.exception("Request failed")
    return JSONResponse({"detail": "Internal error"}, 500)


@app.get("/")
def root() -> dict[str, str]:
    return dict(name="EnerSense AI", docs="/docs")


@app.get("/health")
def health(db=Depends(database)) -> dict[str, str]:
    db.execute(text("SELECT 1"))
    return dict(status="ok")


@app.get("/api/v1/project-info")
def info() -> dict[str, str]:
    return dict(title=TITLE, team=TEAM)


@app.get("/api/v1/dashboard/summary")
def summary(db=Depends(database), _=Depends(user)) -> Summary:
    def count(m):
        return db.scalar(select(func.count()).select_from(m))

    return Summary(
        buildings=count(Building),
        rooms=count(Room),
        devices=count(Device),
        readings=count(Reading),
        energy_kwh=db.scalar(select(func.sum(Energy.kwh))) or 0,
        faults=db.scalar(
            select(func.count())
            .select_from(Fault)
            .where(Fault.active, Fault.kind.startswith(DETECTED))
        ),
    )


for router in (auth, inventory, live, engineering, ml, operations, meters):
    app.include_router(router, prefix="/api/v1")


@app.get("/favicon.ico", include_in_schema=False)
@app.get("/api/v1/icon.svg", include_in_schema=False)
def icon():
    return Response(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect fill="#102039" width="32" height="32" rx="7"/><path fill="#32dcfa" d="M19 2 5 19h10l-2 11 14-18H17z"/></svg>',
        media_type="image/svg+xml",
    )


@app.get("/api/v1/dashboard/power")
def power(db=Depends(database), _=Depends(user)):
    q = (
        select(Reading.timestamp, func.sum(Reading.power_kw).label("power_kw"))
        .group_by(Reading.timestamp)
        .order_by(Reading.timestamp.desc())
        .limit(60)
    )
    return db.execute(q).mappings().all()


def snapshot(token):
    with Session() as db:
        account = resolve(db, token)
        payload = dict(
            summary=summary(db, account),
            status=status(db, account),
            history=power(db, account),
            latest=latest(db),
            campus=campus(db),
        )
        for model in (Building, Floor, Room, Device):
            payload[model.__tablename__] = db.scalars(
                select(model).order_by(model.id)
            ).all()
        return jsonable_encoder(payload)


@app.websocket("/api/v1/dashboard/live")
async def stream(ws: WebSocket):
    await ws.accept()
    try:
        token = await asyncio.wait_for(ws.receive_text(), 10)
        previous = None
        while True:
            update = await run_in_threadpool(snapshot, token)
            if update != previous:
                await ws.send_json(update)
                previous = update
            try:
                message = await asyncio.wait_for(ws.receive(), 5)
                if message["type"] == "websocket.disconnect":
                    return
                await ws.close(1008)
                return
            except asyncio.TimeoutError:
                pass
    except (HTTPException, asyncio.TimeoutError):
        await ws.close(1008)
    except WebSocketDisconnect:
        pass
