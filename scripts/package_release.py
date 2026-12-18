"""Package only project inputs and deliverables, excluding runtime/user data."""

from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import hashlib

ROOT = Path(__file__).resolve().parents[1]
FILES = """
START_HERE.txt .github/workflows/verify.yml .gitattributes README.md AGENTS.md PROJECT_PROGRESS.md .env.example .gitignore pytest.ini setup.bat start.bat stop.bat serve.bat
backend/requirements.txt backend/requirements.in
frontend/index.html frontend/vite.config.ts frontend/tsconfig.json frontend/package.json frontend/package-lock.json
datasets/raw/energydata_complete.csv datasets/raw/uci374.zip datasets/raw/uci235.zip
datasets/simulated/week.csv datasets/simulated/fault_examples.csv
machine_learning/trained_models/results.json machine_learning/trained_models/XGBoost.joblib
machine_learning/trained_models/Random_Forest.joblib machine_learning/trained_models/correction.joblib
reports/inspection.txt reports/uci_predictions.csv reports/validation.json
""".split()


def package():
    target = ROOT / "reports/EnerSense_Software.zip"
    files = {ROOT / f for f in FILES}
    for name in [
        "backend/app",
        "iot_simulator",
        "scripts",
        "tests",
        "data_engineering",
        "machine_learning",
    ]:
        files.update((ROOT / name).rglob("*.py"))
    files.update((ROOT / "documentation").glob("*.md"))
    files.update((ROOT / "documentation/screenshots").glob("*.png"))
    files.difference_update(
        ROOT / path
        for path in (
            "documentation/ACADEMIC_REPORT.md",
            "scripts/submission.py",
            "scripts/review.py",
        )
    )
    for ext in ("*.ts", "*.css", "*.tsx"):
        files.update((ROOT / "frontend/src").rglob(ext))
    with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=5) as archive:
        for folder in (
            "database",
            "datasets/processed",
            "frontend/src/components",
            "frontend/src/layouts",
            "frontend/src/charts",
            "machine_learning/forecasting",
            "data_engineering/extraction",
            "data_engineering/transformation",
            "data_engineering/validation",
            "data_engineering/loading",
        ):
            archive.writestr(folder + "/.gitkeep", "")
        for file in sorted(files):
            relative = file.relative_to(ROOT)
            if file.resolve() != file or file.suffix in {".log", ".db", ".env"}:
                raise ValueError(relative)
            archive.write(file, relative.as_posix())
    with ZipFile(target) as archive:
        assert archive.testzip() is None
        print(len(archive.namelist()), "archive entries")
    print(
        target, target.stat().st_size, hashlib.sha256(target.read_bytes()).hexdigest()
    )


if __name__ == "__main__":
    package()
