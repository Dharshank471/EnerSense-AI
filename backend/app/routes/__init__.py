from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from ..database import database
from ..models import Building, Floor, Room, Device, Sensor
from ..schemas import BuildingInput, FloorInput, RoomInput, DeviceInput
from ..security import user, allow

inventory = APIRouter()
manage = allow("Building Manager")


def register(path, model, schema):
    def get(db, id):
        row = db.get(model, id)
        if not row:
            raise HTTPException(404, "Unknown record")
        return row

    @inventory.get(path)
    def listing(db=Depends(database), _=Depends(user)):
        return db.scalars(select(model).order_by(model.id)).all()

    @inventory.get(path + "/{id}")
    def detail(id: int, db=Depends(database), _=Depends(user)):
        return get(db, id)

    @inventory.post(path)
    def create(data: schema, db=Depends(database), _=Depends(manage)):
        row = model(**data.model_dump())
        db.add(row)
        if model == Device:
            db.add(Sensor(device=row))
        db.commit()
        return row

    @inventory.put(path + "/{id}")
    def update(id: int, data: schema, db=Depends(database), _=Depends(manage)):
        row = get(db, id)
        for key, value in data.model_dump().items():
            setattr(row, key, value)
        db.commit()
        return row

    @inventory.delete(path + "/{id}")
    def remove(id: int, db=Depends(database), _=Depends(manage)):
        row = get(db, id)
        if model == Device:
            sensor = db.scalar(select(Sensor).filter_by(device_id=id))
            if sensor:
                db.delete(sensor)
                db.flush()
        db.delete(row)
        db.commit()
        return {"ok": True}


for args in [
    ("/buildings", Building, BuildingInput),
    ("/floors", Floor, FloorInput),
    ("/rooms", Room, RoomInput),
    ("/devices", Device, DeviceInput),
]:
    register(*args)
