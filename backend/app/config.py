import os, secrets
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
URL = os.getenv("DATABASE_URL", f"sqlite:///{ROOT / 'database/energy.db'}")
SECRET = os.getenv("JWT_SECRET") or secrets.token_hex(32)
if len(SECRET) < 32:
    raise ValueError("JWT_SECRET too short")
TEAM = os.getenv("TEAM", "Project Team")
TITLE = "An Integrated Data Engineering and Machine Learning Framework for Energy Prediction and Fault Detection in Smart Buildings"
