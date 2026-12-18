"""Fetch only the primary demo input. Never replace an existing raw file."""
import hashlib
import io
import time
import urllib.request
import zipfile

from data_engineering.pipelines.uci import RAW, ROOT, SHA

URL = "https://archive.ics.uci.edu/static/public/374/appliances+energy+prediction.zip"


def ensure(root=ROOT):
    target = root / RAW
    target.parent.mkdir(parents=True, exist_ok=True)
    archive = target.with_name("uci374.zip")
    if target.exists():
        data = target.read_bytes()
    else:
        if archive.exists():
            payload = archive.read_bytes()
        else:
            for attempt in range(3):
                try:
                    with urllib.request.urlopen(URL, timeout=60) as response:
                        payload = response.read()
                    break
                except OSError:
                    if attempt == 2:
                        raise
                    time.sleep(2 ** attempt)
        with zipfile.ZipFile(io.BytesIO(payload)) as z:
            data = z.read(next(n for n in z.namelist() if n.endswith(target.name)))
    if hashlib.sha256(data).hexdigest() != SHA:
        raise ValueError("UCI 374 checksum mismatch. Existing raw files were preserved.")
    if not target.exists():
        if not archive.exists():
            with archive.open("xb") as stream:
                stream.write(payload)
        with target.open("xb") as stream:
            stream.write(data)


if __name__ == "__main__":
    try:
        ensure()
    except (ValueError, OSError, StopIteration, zipfile.BadZipFile) as exc:
        raise SystemExit(f"Dataset setup failed ({exc}). See documentation/DATASET_INFORMATION.md.")
    print("UCI 374 verified.")
