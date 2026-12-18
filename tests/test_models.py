from datetime import datetime
from random import Random
from iot_simulator.generator import environment, sample
from machine_learning.fault_detection.features import features, classify


def test_nighttime_inference_ignores_status():
    from backend.app.routes.ml import results

    tree = results()["detector"]["tree"]
    rng = Random(42)
    for hour, expected in [(17, "Unexpected nighttime usage"), (6, "Normal")]:
        t = datetime(2026, 1, 5, hour)
        env = environment(t, "Classroom", rng)
        row = sample("Fan", 65, env, 5, rng, "Unexpected nighttime usage")
        row["status"] = "Offline sensor"
        assert (
            classify(tree, features(t, "Fan", 65, "Classroom", row, None)) == expected
        )


def test_held_out_scores():
    from backend.app.routes.ml import results
    from backend.app.config import ROOT
    import pandas as pd
    import pytest

    report = results()["forecast"]
    predictions = pd.read_csv(ROOT / "reports/uci_predictions.csv")
    assert len(predictions) == report["test_rows"] == 2939
    for name, score in report["test"].items():
        error = predictions.actual - predictions[name]
        assert error.abs().mean() == pytest.approx(score["mae"])
        assert (error.pow(2).mean() ** 0.5) == pytest.approx(score["rmse"])
