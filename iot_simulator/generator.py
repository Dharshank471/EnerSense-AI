from math import sin, pi
from datetime import timedelta


def environment(t, name, rng):
    local = t + timedelta(hours=5, minutes=30)
    h = local.hour
    busy = 8 <= h < 18 and local.weekday() < 5
    always = name in ("Security Room", "Server Room")
    people = (
        0
        if name == "Server Room"
        else 1
        if always
        else rng.randint(1, 25)
        if busy
        else 0
    )
    temp = 27 + 4 * sin((h - 9) * pi / 12) + rng.uniform(-1, 1)
    return people, temp, rng.uniform(42, 65), busy or always


def sample(kind, watts, env, seconds, rng, fault=None, previous=None):
    people, temp, rh, scheduled = env
    if fault == "Stuck sensor" and previous:
        return dict(
            previous, status=fault, energy_kwh=previous["power_kw"] * seconds / 3600
        )
    on = kind in ("Server", "Smart meter") or scheduled and (people > 0 or kind == "AC")
    if fault in (
        "Excessive power consumption",
        "AC malfunction",
        "Unexpected nighttime usage",
    ):
        on = True
    if fault == "Offline sensor":
        on = False
    load = (
        rng.uniform(0.55, 0.98)
        if kind in ("Server", "Computer", "AC")
        else rng.uniform(0.95, 1)
    )
    if fault in ("Excessive power consumption", "AC malfunction"):
        load = 1.65
    v = rng.uniform(225, 235) if fault != "Offline sensor" else 0
    pf = rng.uniform(0.85, 0.99)
    current = watts * load / (v * pf) if on else 0
    kw = v * current * pf / 1000
    return dict(
        voltage=v,
        current=current,
        power_factor=pf,
        power_kw=kw,
        energy_kwh=kw * seconds / 3600,
        temperature=42 if fault in ("High temperature", "AC malfunction") else temp,
        humidity=rh,
        occupancy=people,
        status=fault or ("On" if on else "Off"),
        source="simulated",
    )


if __name__ == "__main__":
    import csv, random
    from datetime import datetime
    from pathlib import Path

    rng = random.Random(42)
    with (Path(__file__).resolve().parents[1] / "datasets/simulated/week.csv").open(
        "w", newline=""
    ) as file:
        for i in range(7 * 24 * 12):
            t = datetime(2026, 1, 5) + timedelta(minutes=5 * i)
            env = environment(t, "Classroom", rng)
            for j, (kind, w) in enumerate(
                [("AC", 1800), ("Light", 36), ("Fan", 65)], 1
            ):
                row = dict(
                    timestamp=t.isoformat() + "Z",
                    building_id=1,
                    room_id=1,
                    device_id=j,
                    kind=kind,
                    **sample(kind, w, env, 300, rng),
                )
                if i == 0 and j == 1:
                    writer = csv.DictWriter(file, fieldnames=row)
                    writer.writeheader()
                writer.writerow(row)
