from datetime import datetime, timezone, timedelta
import jwt
import time
from threading import Lock
from collections import deque
from fastapi import Request
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer
from sqlalchemy import select
from ..database import database
from ..models import Activity, User
from ..config import SECRET
from ..schemas import Setup, Change, Account, Login

auth = APIRouter()
hasher = PasswordHasher()
dummy = hasher.hash(SECRET)
admin = "Administrator"


def verify(encoded, password):
    try:
        return hasher.verify(encoded, password)
    except VerifyMismatchError:
        return False


def resolve(db, token):
    try:
        data = jwt.decode(
            token,
            SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "v"]},
        )
        u = db.get(User, int(data["sub"]))
        if u and u.version == data["v"]:
            return u
    except (jwt.InvalidTokenError, ValueError):
        pass
    raise HTTPException(401, "Sign in again")


def user(db=Depends(database), credentials=Depends(HTTPBearer())):
    return resolve(db, credentials.credentials)


def allow(*roles):
    def check(u=Depends(user)):
        if u.role not in (admin, *roles):
            raise HTTPException(403, "Insufficient permissions")
        return u

    return check


@auth.get("/auth/setup")
def needed(db=Depends(database)) -> dict[str, bool]:
    return {"required": db.scalar(select(User.id).limit(1)) is None}


def create(db, data, role, first=False):
    u = User(
        username=data.username, password_hash=hasher.hash(data.password), role=role
    )
    if first:
        u.id = 1
    db.add(u)
    db.flush()
    db.add(Activity(event="account created", user_id=u.id))
    db.commit()
    return dict(username=u.username, role=u.role)


@auth.post("/auth/setup")
def setup(data: Setup, db=Depends(database)):
    if not needed(db)["required"]:
        raise HTTPException(409, "Already configured")
    return create(db, data, admin, True)


@auth.post("/users")
def add(data: Account, db=Depends(database), _=Depends(allow())):
    return create(db, data, data.role)


# The application runs in one worker. Bound expensive login attempts per client.
attempts = {}
attempt_lock = Lock()


def login_limit(request: Request):
    key = request.client.host if request.client else "local"
    current = time.monotonic()
    with attempt_lock:
        for host in list(attempts):
            if attempts[host][-1] <= current - 60:
                del attempts[host]
        times = attempts.setdefault(key, deque())
        while times and times[0] <= current - 60:
            times.popleft()
        if len(times) >= 20:
            raise HTTPException(
                429,
                "Too many sign-in attempts. Retry in a minute.",
                headers={"Retry-After": "60"},
            )
        times.append(current)


@auth.post("/auth/login", dependencies=[Depends(login_limit)])
def login(data: Login, db=Depends(database)) -> dict[str, str]:
    u = db.scalar(select(User).filter_by(username=data.username))
    ok = verify(u.password_hash if u else dummy, data.password) and u
    db.add(
        Activity(event="login" if ok else "login failed", user_id=u.id if u else None)
    )
    db.commit()
    if not ok:
        raise HTTPException(401, "Invalid credentials")
    return dict(
        token=jwt.encode(
            dict(
                sub=str(u.id),
                v=u.version,
                exp=datetime.now(timezone.utc) + timedelta(hours=4),
            ),
            SECRET,
            algorithm="HS256",
        ),
        role=u.role,
        username=u.username,
    )


def revoke(db, u, event):
    u.version += 1
    db.add(Activity(event=event, user_id=u.id))
    db.commit()
    return {"ok": True}


@auth.post("/auth/logout")
def logout(db=Depends(database), u=Depends(user)):
    return revoke(db, u, "logout")


@auth.post("/auth/password")
def change(data: Change, db=Depends(database), u=Depends(user)):
    if not verify(u.password_hash, data.current):
        raise HTTPException(403, "Incorrect password")
    u.password_hash = hasher.hash(data.password)
    return revoke(db, u, "password changed")
