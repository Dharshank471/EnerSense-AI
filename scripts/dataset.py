import sys, zipfile, urllib.request, shutil
from pathlib import Path
import pandas as pd

folder = Path(__file__).resolve().parents[1] / "datasets/raw"
file = folder / "energydata_complete.csv"
archive = folder / "uci374.zip"
if "--download" in sys.argv and not file.exists():
    if not archive.exists():
        data = urllib.request.urlopen(
            "https://archive.ics.uci.edu/static/public/374/appliances+energy+prediction.zip",
            timeout=60,
        ).read()
        with archive.open("xb") as out:
            out.write(data)
    with zipfile.ZipFile(archive) as z:
        data = z.read(next(n for n in z.namelist() if n.endswith(file.name)))
        with file.open("xb") as out:
            out.write(data)
elif len(sys.argv) > 1 and sys.argv[1] != "--download":
    with Path(sys.argv[1]).open("rb") as src, file.open("xb") as out:
        shutil.copyfileobj(src, out)
df = pd.read_csv(file, parse_dates=["date"])
print("Records and columns", df.shape)
print(pd.DataFrame({"type": df.dtypes, "missing": df.isna().sum()}).to_string())
print("Duplicates", df.duplicated().sum(), "range", df.date.min(), df.date.max())
print(
    "Appliances and lights Wh, temperatures and dew point deg C, RH %, pressure mm Hg, wind m/s, visibility km, rv1/rv2 random"
)
print(df.describe().T.to_string())
