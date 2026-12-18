"""Optional meter export adapter. Keep supplied measurements out of simulation."""

import csv, io, math
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from ..security import allow

router = APIRouter(tags=["Meter exports"])
MAX_BYTES = 2_000_000


def analyze(content):
    rows = csv.DictReader(io.StringIO(content.decode("utf-8-sig")))
    if rows.fieldnames != ["timestamp", "power_kw"]:
        raise ValueError("Expected timestamp,power_kw headers.")
    points = []
    for row in rows:
        if None in row:
            raise ValueError("Unexpected extra column.")
        stamp = datetime.fromisoformat(row["timestamp"])
        if stamp.tzinfo is None:
            raise ValueError("Timestamps need a UTC offset or Z.")
        kw = float(row["power_kw"])
        if not math.isfinite(kw) or not 0 <= kw <= 1_000_000:
            raise ValueError("Invalid power in kW.")
        stamp = stamp.astimezone(timezone.utc)
        if points and stamp <= points[-1][0]:
            raise ValueError("Use strictly increasing timestamps.")
        points.append((stamp, kw))
    if len(points) < 2:
        raise ValueError("Provide at least two observations.")
    intervals = [(v[0] - u[0]).total_seconds() for u, v in zip(points, points[1:])]
    if len(set(intervals)) != 1 or intervals[0] > 86400:
        raise ValueError("Expected equal intervals up to one day with no gaps.")
    # Left-endpoint integration over complete observed intervals.
    return dict(
        samples=len(points),
        interval=intervals[0],
        peak=max(p[1] for p in points),
        energy=sum(p[1] for p in points[:-1]) * intervals[0] / 3600,
        start=points[0][0],
        end=points[-1][0],
        preview=[dict(timestamp=t, kw=kw) for t, kw in points[-144:]],
    )


@router.post("/meters/analyze")
def upload(
    file: UploadFile, _=Depends(allow("Building Manager", "Maintenance Engineer"))
):
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "CSV must be at most 2 MB.")
    try:
        return analyze(content)
    except (csv.Error, ValueError, TypeError, OverflowError) as exc:
        raise HTTPException(
            422,
            "Check the CSV headers, UTC offsets, regular intervals and nonnegative kW values.",
        ) from exc
