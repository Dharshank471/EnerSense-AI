import json
from functools import lru_cache
from fastapi import HTTPException
from ..config import ROOT

RESULT = ROOT / "machine_learning/trained_models/results.json"


@lru_cache(maxsize=1)
def read_result(version):
    return json.loads(RESULT.read_text(encoding="utf-8"))


def results():
    try:
        return read_result(RESULT.stat().st_mtime_ns)
    except (OSError, ValueError) as exc:
        raise HTTPException(
            503, "Model results unavailable. Run python -m machine_learning.train."
        ) from exc
