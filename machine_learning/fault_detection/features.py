"""Measurement-only inputs shared by synthetic training and live detection."""

from datetime import timedelta

FEATURES = [
    "voltage_v",
    "rated_fraction",
    "temperature_c",
    "repeated",
    "unscheduled_load",
]


def features(t, kind, watts, room, reading, prior):
    local = t + timedelta(hours=5, minutes=30)
    scheduled = (
        room in ("Server Room", "Security Room")
        or kind in ("Server", "Smart meter")
        or (local.weekday() < 5 and 8 <= local.hour < 18)
    )
    repeat = prior is not None and all(
        reading[k] == prior[k]
        for k in ("voltage", "power_kw", "temperature", "humidity", "power_factor")
    )
    return [
        reading["voltage"],
        reading["power_kw"] * 1000 / watts,
        reading["temperature"],
        int(repeat),
        int(not scheduled and reading["power_kw"] > 0),
    ]


def classify(tree, values):
    while "label" not in tree:
        tree = tree["left" if values[tree["feature"]] <= tree["threshold"] else "right"]
    return tree["label"]
