import pandas as pd
import pytest


def test_uci_features():
    from data_engineering.pipelines.uci import validate, transform, ROOT, RAW

    raw = pd.read_csv(ROOT / RAW)
    clean = validate(raw)
    features = transform(clean)
    assert len(features) == 19591
    assert not features.isna().any().any()
    assert features.iloc[0].Wh_lag144 == clean.iloc[0].Appliances
    changed = clean.copy()
    changed.iloc[144, :] = 0
    pd.testing.assert_series_equal(
        features.iloc[0, :-1], transform(changed).iloc[0, :-1]
    )
    for bad in [raw.drop(index=7), pd.concat([raw, raw.iloc[:1]]), raw.mask(raw == 0)]:
        with pytest.raises(ValueError):
            validate(bad)


@pytest.mark.parametrize("case", ["same", "changed", "locked_csv", "locked_manifest"])
def test_publish_on_repeat_run(tmp_path, monkeypatch, case):
    import json
    from pathlib import Path
    from data_engineering.pipelines import uci

    staged = tmp_path / "staged"
    staged.mkdir()
    original = tmp_path / "clean.csv"
    original.write_bytes(b"old" if case == "changed" else b"data")
    before = original.stat().st_mtime_ns
    (staged / "clean.csv").write_bytes(b"data")
    (staged / "train.csv").write_bytes(b"train")
    (tmp_path / "train.csv").write_bytes(b"train")

    def denied(*args, **kwargs):
        raise PermissionError("Access denied")

    if case == "locked_csv":
        monkeypatch.setattr(uci, "cmp", denied)
    if case == "locked_manifest":
        monkeypatch.setattr(Path, "replace", denied)
    report = {"run_id": 42}
    uci.publish(staged, tmp_path, report)
    folder = Path(report["output_dir"])
    assert (folder == tmp_path) == (case == "same")
    assert original.stat().st_mtime_ns == before
    assert (folder / "clean.csv").read_bytes() == b"data"
    assert (folder / "train.csv").read_bytes() == b"train"
    assert json.loads((folder / "manifest.json").read_text()) == report
