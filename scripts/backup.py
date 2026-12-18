"""Create a verified SQLite snapshot without stopping the simulator."""

import sqlite3
from pathlib import Path
from datetime import datetime, timezone
from sqlalchemy.engine import make_url
from backend.app.config import URL, ROOT


def backup(source, directory):
    directory.mkdir(parents=True, exist_ok=True)
    dest = directory / datetime.now(timezone.utc).strftime("energy-%Y%m%dT%H%M%S%fZ.db")
    with (
        sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as db,
        sqlite3.connect(dest) as copy,
    ):
        db.backup(copy)
        if (
            copy.execute("PRAGMA integrity_check").fetchone() != ("ok",)
            or copy.execute("PRAGMA foreign_key_check").fetchone()
        ):
            raise RuntimeError("Backup failed integrity checks")
    db.close()
    copy.close()
    return dest


if __name__ == "__main__":
    url = make_url(URL)
    if url.get_backend_name() != "sqlite":
        raise SystemExit("SQLite only")
    print(backup(Path(url.database), ROOT / "database/backups"))
