from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    CheckConstraint,
    Boolean,
    select,
)
from sqlalchemy.orm import relationship
from ..database import Base


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def fk(table, optional=False):
    return Column(Integer, ForeignKey(table + ".id"), nullable=optional, index=True)


def label():
    return Column(String(100), nullable=False)


def number():
    return Column(Float, nullable=False)


class Record(Base):
    __abstract__ = True
    id = Column(Integer, primary_key=True)
    created_at = Column(DateTime, default=now, nullable=False, index=True)
    updated_at = Column(DateTime, default=now, onupdate=now, nullable=False)


class User(Record):
    __tablename__ = "users"
    username = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(512), nullable=False)
    role = label()
    version = Column(Integer, default=0, nullable=False)
    __table_args__ = (
        CheckConstraint(
            "role IN ('Administrator','Building Manager','Maintenance Engineer','Viewer')"
        ),
    )


class Building(Record):
    __tablename__ = "buildings"
    name = Column(String(100), unique=True, nullable=False)


class Floor(Record):
    __tablename__ = "floors"
    name = label()
    building_id = fk("buildings")
    building = relationship(Building)
    __table_args__ = (UniqueConstraint("building_id", "name"),)


class Room(Record):
    __tablename__ = "rooms"
    name = label()
    floor_id = fk("floors")
    floor = relationship(Floor)
    __table_args__ = (UniqueConstraint("floor_id", "name"),)


class Device(Record):
    __tablename__ = "devices"
    name = label()
    room_id = fk("rooms")
    room = relationship(Room)
    kind = label()
    watts = number()
    __table_args__ = (UniqueConstraint("room_id", "name"), CheckConstraint("watts>0"))


class Sensor(Record):
    __tablename__ = "sensors"
    device_id = fk("devices")
    device = relationship(Device)
    __table_args__ = (UniqueConstraint("device_id"),)


class Reading(Record):
    __tablename__ = "sensor_readings"
    sensor_id = fk("sensors")
    building_id = fk("buildings")
    room_id = fk("rooms")
    device_id = fk("devices")
    timestamp = Column(DateTime, index=True, nullable=False)
    voltage = number()
    current = number()
    power_factor = number()
    power_kw = number()
    energy_kwh = number()
    temperature = number()
    humidity = number()
    occupancy = Column(Integer, nullable=False)
    status = label()
    source = label()
    __table_args__ = (
        CheckConstraint(
            "power_factor BETWEEN 0 AND 1 AND power_kw>=0 AND energy_kwh>=0"
        ),
        UniqueConstraint("device_id", "timestamp"),
    )


class Energy(Record):
    __tablename__ = "energy_consumption"
    reading_id = fk("sensor_readings")
    kwh = number()
    __table_args__ = (UniqueConstraint("reading_id"), CheckConstraint("kwh>=0"))


class Dataset(Record):
    __tablename__ = "datasets"
    name = label()
    source = label()
    path = Column(String(512), nullable=False)


class Pipeline(Record):
    __tablename__ = "pipeline_runs"
    dataset_id = fk("datasets")
    status = label()


class Prediction(Record):
    __tablename__ = "predictions"
    run_id = fk("pipeline_runs")
    building_id = fk("buildings")
    target_time = Column(DateTime, index=True, nullable=False)
    kwh = number()


class Fault(Record):
    __tablename__ = "faults"
    device_id = fk("devices")
    kind = label()
    active = Column(Boolean, default=True, index=True, nullable=False)


class Alert(Record):
    __tablename__ = "alerts"
    fault_id = fk("faults")
    message = label()


class Ticket(Record):
    __tablename__ = "maintenance_tickets"
    alert_id = fk("alerts")
    assigned_to = fk("users", True)
    status = label()


class Metric(Record):
    __tablename__ = "model_metrics"
    run_id = fk("pipeline_runs")
    model = label()
    name = label()
    value = number()


class Activity(Record):
    __tablename__ = "activity_logs"
    user_id = fk("users", True)
    event = label()


def seed(db):
    if db.scalar(select(Activity).where(Activity.event == "demo initialized")):
        return
    b = Building(name="Smart Academic Building")
    db.add_all([b, Activity(event="demo initialized")])
    for floor, rooms in [
        ("Ground Floor", ["Reception", "Security Room", "Administration Office"]),
        ("First Floor", ["Computer Laboratory", "Classroom", "Seminar Hall"]),
        ("Second Floor", ["Server Room", "Research Laboratory", "Library"]),
    ]:
        f = Floor(name=floor, building=b)
        for name in rooms:
            r = Room(name=name, floor=f)
            equipment = {"Light": 36, "Smart meter": 3, "AC": 1800}
            if name == "Server Room":
                equipment["Server"] = 650
            else:
                equipment["Fan"] = 65
            if name not in ("Server Room", "Classroom", "Seminar Hall"):
                equipment["Computer"] = 180
            for kind, w in equipment.items():
                for i in range(
                    12 if kind == "Computer" and name == "Computer Laboratory" else 1
                ):
                    db.add(
                        Sensor(
                            device=Device(
                                room=r, name=f"{kind} {i + 1}", kind=kind, watts=w
                            )
                        )
                    )
    db.commit()
