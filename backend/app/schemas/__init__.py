from pydantic import BaseModel, Field, ConfigDict
from typing import Literal, Annotated

Name = Annotated[str, Field(min_length=1, max_length=100, pattern=r"^\S.*$")]
ID = Annotated[int, Field(gt=0)]


class BuildingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Name


class FloorInput(BuildingInput):
    building_id: ID


class RoomInput(BuildingInput):
    floor_id: ID


class DeviceInput(BuildingInput):
    room_id: ID
    kind: Literal["AC", "Fan", "Light", "Computer", "Server", "Smart meter"]
    watts: float = Field(gt=0, le=100000)


class Login(BaseModel):
    username: Name
    password: str = Field(max_length=256)


Password = Annotated[str, Field(min_length=12, max_length=256)]


class Setup(Login):
    password: Password


class Account(Setup):
    role: Literal["Administrator", "Building Manager", "Maintenance Engineer", "Viewer"]


class Change(BaseModel):
    current: str = Field(max_length=256)
    password: Password


class Summary(BaseModel):
    buildings: int
    rooms: int
    devices: int
    readings: int
    energy_kwh: float
    faults: int


class Injection(BaseModel):
    device_id: ID
    kind: Literal[
        "Excessive power consumption",
        "AC malfunction",
        "Offline sensor",
        "Stuck sensor",
        "Unexpected nighttime usage",
        "High temperature",
    ]
