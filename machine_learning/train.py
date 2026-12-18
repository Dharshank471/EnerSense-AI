"""Train and evaluate separate residential and simulated models."""

import hashlib, io, json, random
from datetime import datetime, timedelta, timezone
from typing import get_args
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import (
    mean_absolute_error,
    root_mean_squared_error,
    r2_score,
    classification_report,
)
from xgboost import XGBRegressor

from backend.app.config import ROOT
from backend.app.schemas import Injection
from data_engineering.pipelines.uci import SHA, RAW, validate, transform
from iot_simulator.generator import environment, sample
from machine_learning.fault_detection.features import FEATURES, features, classify

OUT = ROOT / "machine_learning/trained_models"
SEED = 42


def scores(y, pred):
    return dict(
        mae=float(mean_absolute_error(y, pred)),
        rmse=float(root_mean_squared_error(y, pred)),
        r2=float(r2_score(y, pred)),
    )


def forecast():
    raw = (ROOT / RAW).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Unexpected UCI file")
    clean = validate(pd.read_csv(io.BytesIO(raw)))
    target = clean.index[-1] + pd.Timedelta(minutes=10)
    clean.loc[target] = np.nan
    data = transform(clean)
    y = data.pop("target_Wh").iloc[:-1]
    x = data.iloc[:-1]
    a, b = 7 * len(x) // 10, 85 * len(x) // 100
    models = {
        "Random Forest": RandomForestRegressor(
            n_estimators=80,
            max_depth=15,
            min_samples_leaf=4,
            max_features=0.6,
            n_jobs=3,
            random_state=SEED,
        ),
        "XGBoost": XGBRegressor(
            n_estimators=180,
            max_depth=5,
            learning_rate=0.045,
            subsample=0.85,
            colsample_bytree=0.85,
            random_state=SEED,
            n_jobs=3,
        ),
    }
    for name, model in models.items():
        model.fit(x.iloc[:a], y.iloc[:a])
        joblib.dump(model, OUT / (name.replace(" ", "_") + ".joblib"), compress=3)

    # Learn a correction to the previous measurement with absolute loss.
    columns = [
        "Appliances_lag1",
        "Wh_mean6",
        "Wh_lag6",
        "Wh_lag144",
        "hour",
        "weekday",
        "lights_lag1",
    ]
    corrections = {}
    trials = {}
    for depth in (3, 5):
        m = XGBRegressor(
            n_estimators=100,
            max_depth=depth,
            learning_rate=0.07,
            objective="reg:absoluteerror",
            random_state=SEED,
            n_jobs=3,
        )
        m.fit(x[columns].iloc[:a], (y - x.Appliances_lag1).iloc[:a])
        corrections[depth] = m
        estimate = (x.Appliances_lag1.iloc[a:b] + m.predict(x[columns].iloc[a:b])).clip(
            lower=0
        )
        trials[depth] = scores(y.iloc[a:b], estimate)["mae"]
    depth = min(trials, key=trials.get)
    correction = corrections[depth]
    joblib.dump(
        dict(model=correction, features=columns, offset="Appliances_lag1"),
        OUT / "correction.joblib",
    )

    def predict(frame):
        return {
            "Previous interval": frame.Appliances_lag1.to_numpy(),
            "XGBoost correction": (
                frame.Appliances_lag1.to_numpy() + correction.predict(frame[columns])
            ).clip(min=0),
            **{k: m.predict(frame).clip(min=0) for k, m in models.items()},
        }

    validation = {k: scores(y.iloc[a:b], p) for k, p in predict(x.iloc[a:b]).items()}
    selected = min(validation, key=lambda k: validation[k]["mae"])
    guesses = predict(x.iloc[b:])
    test = {k: scores(y.iloc[b:], p) for k, p in guesses.items()}
    replay = pd.DataFrame({"actual": y.iloc[b:], **guesses})
    replay.to_csv(ROOT / "reports/uci_predictions.csv")
    return dict(
        sha256=SHA,
        selected=selected,
        correction_depth=depth,
        validation_trials=trials,
        validation=validation,
        test=test,
        train_rows=a,
        validation_rows=b - a,
        test_rows=len(y) - b,
        next_time=str(target),
        next_wh={k: float(v[0]) for k, v in predict(data.tail(1)).items()},
        replay=json.loads(
            replay.tail(144).reset_index().to_json(orient="records", date_format="iso")
        ),
    )


def synthetic():
    rng = random.Random(SEED)
    labels = ["Normal", *get_args(Injection.model_fields["kind"].annotation)]
    devices = [
        ("AC", 1800),
        ("Fan", 65),
        ("Light", 36),
        ("Computer", 180),
        ("Server", 650),
        ("Smart meter", 3),
    ]
    rows = []
    for i in range(28 * 144):
        t = datetime(2026, 1, 5) + timedelta(minutes=i * 10)
        for label in labels:
            kind, w = rng.choice(devices)
            room = rng.choice(["Security Room", "Server Room", "Classroom", "Library"])
            if label == "AC malfunction":
                kind, w = devices[0]
            if label == "Unexpected nighttime usage":
                if 8 <= (t + timedelta(hours=5, minutes=30)).hour < 18:
                    continue
                kind, w = rng.choice(devices[:4])
                room = "Classroom"
            env = environment(t, room, rng)
            prior = sample(kind, w, env, 5, rng)
            current = sample(
                kind, w, env, 5, rng, None if label == "Normal" else label, prior
            )
            rows.append(
                [
                    t.isoformat() + "Z",
                    *features(t, kind, w, room, current, prior),
                    label,
                ]
            )
    return pd.DataFrame(rows, columns=["timestamp", *FEATURES, "label"])


def detector():
    df = synthetic()
    df.to_csv(ROOT / "datasets/simulated/fault_examples.csv", index=False)
    train = df.timestamp < "2026-01-26"
    model = DecisionTreeClassifier(max_depth=10, random_state=SEED).fit(
        df.loc[train, FEATURES], df.loc[train, "label"]
    )
    tree = model.tree_

    def export(i):
        if tree.children_left[i] == -1:
            return dict(label=str(model.classes_[tree.value[i].argmax()]))
        return dict(
            feature=int(tree.feature[i]),
            threshold=float(tree.threshold[i]),
            left=export(tree.children_left[i]),
            right=export(tree.children_right[i]),
        )

    rules = export(0)
    pred = [classify(rules, v) for v in df.loc[~train, FEATURES].values]
    metrics = classification_report(
        df.loc[~train, "label"], pred, output_dict=True, zero_division=0
    )
    return dict(
        tree=rules,
        features=FEATURES,
        train_rows=int(train.sum()),
        test_rows=len(pred),
        metrics=metrics,
    )


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True, parents=True)
    result = dict(
        forecast=forecast(),
        detector=detector(),
        trained=datetime.now(timezone.utc).isoformat(),
    )
    temp = OUT / "results.tmp"
    temp.write_text(json.dumps(result, allow_nan=False))
    temp.replace(OUT / "results.json")
    print(result["forecast"]["selected"], result["forecast"]["test"])
    print(result["detector"]["metrics"]["macro avg"])
