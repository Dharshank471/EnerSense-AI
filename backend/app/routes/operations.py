from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select, update, func
from ..database import database
from ..models import (
    Alert,
    Ticket,
    Fault,
    Activity,
    User,
    Device,
    Room,
    Energy,
    Reading,
    now,
)
from ..security import user, allow
from ..services.artifacts import results
from ..services import DETECTED
from ..config import TEAM

router = APIRouter(tags=["Operations"])
operator = allow("Building Manager", "Maintenance Engineer")


def incidents(db):
    query = (
        select(Ticket, Alert, Fault, Device.name, Room.name, User.username)
        .select_from(Ticket)
        .join(Alert, Ticket.alert_id == Alert.id)
        .join(Fault, Fault.id == Alert.fault_id)
        .join(Device, Device.id == Fault.device_id)
        .join(Room, Room.id == Device.room_id)
        .outerjoin(User, User.id == Ticket.assigned_to)
        .where(Fault.kind.startswith(DETECTED))
        .order_by(Ticket.id.desc())
    )
    return [
        dict(
            id=t.id,
            alert=a.id,
            issue=a.message,
            device=f.device_id,
            name=name,
            room=room,
            active=f.active,
            owner=owner,
            status=t.status,
            created=t.created_at.isoformat(timespec="seconds") + "Z",
            updated=t.updated_at.isoformat(timespec="seconds") + "Z",
        )
        for t, a, f, name, room, owner in db.execute(query)
    ]


@router.get("/maintenance")
def queue(db=Depends(database), _=Depends(user)):
    return incidents(db)


@router.post("/maintenance/{ticket_id}/{action}")
def transition(
    ticket_id: int,
    action: Literal["claim", "resolve"],
    db=Depends(database),
    actor=Depends(operator),
):
    stmt = update(Ticket).where(Ticket.id == ticket_id)
    if action == "claim":
        stmt = stmt.where(Ticket.status == "Open").values(
            status="In progress", assigned_to=actor.id
        )
    else:
        cleared = (
            select(Alert.id)
            .join(Fault, Alert.fault_id == Fault.id)
            .where(Fault.active.is_(False))
        )
        stmt = stmt.where(
            Ticket.status == "In progress", Ticket.alert_id.in_(cleared)
        ).values(status="Resolved")
        if actor.role != "Administrator":
            stmt = stmt.where(Ticket.assigned_to == actor.id)
    if db.execute(stmt.execution_options(synchronize_session=False)).rowcount != 1:
        raise HTTPException(
            409,
            "Check ticket status, ownership and whether the latest reading has cleared.",
        )
    db.add(Activity(user_id=actor.id, event=f"Ticket {ticket_id} {action}"))
    db.commit()
    return {"ok": True}


def tables(db):
    items = incidents(db)
    f = results()["forecast"]
    return {
        "Simulated overview": [
            ["Metric", "Value"],
            ["Team", TEAM],
            ["Generated UTC", now().isoformat(timespec="seconds") + "Z"],
            ["Device readings", db.scalar(select(func.count(Reading.id)))],
            [
                "Lifetime energy (kWh)",
                round(db.scalar(select(func.sum(Energy.kwh))) or 0, 6),
            ],
            ["Active detections", sum(i["active"] for i in items)],
            ["Unresolved tickets", sum(i["status"] != "Resolved" for i in items)],
        ],
        "UCI residential test": [
            ["Method", "MAE (Wh)", "RMSE (Wh)", "R squared"],
            *[
                [k, *[round(m[n], 4) for n in ("mae", "rmse", "r2")]]
                for k, m in f["test"].items()
            ],
        ],
        "Simulated incidents": [
            [
                "Ticket",
                "Opened UTC",
                "Room",
                "Device",
                "Alert",
                "Signal",
                "Owner",
                "Status",
            ],
            *[
                [
                    i["id"],
                    i["created"],
                    i["room"],
                    f"{i['name']} #{i['device']}",
                    i["issue"],
                    "Active" if i["active"] else "Cleared",
                    i["owner"] or "Unassigned",
                    i["status"],
                ]
                for i in items
            ],
        ],
    }


@router.get("/reports/{kind}")
def report(kind: Literal["pdf", "xlsx"], db=Depends(database), _=Depends(user)):
    from ..services.exports import render

    body = render(tables(db), kind)
    media = (
        "application/pdf"
        if kind == "pdf"
        else "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    return Response(
        body,
        media_type=media,
        headers={
            "Content-Disposition": f'attachment; filename="EnerSense-report.{kind}"',
            "Cache-Control": "no-store",
        },
    )
