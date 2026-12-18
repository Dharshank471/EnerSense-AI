import os, socket, subprocess, sys, time, shutil, urllib.request, msvcrt
from pathlib import Path

root = Path(__file__).resolve().parents[1]
os.chdir(root)
runtime = root / ".runtime"
runtime.mkdir(exist_ok=True)
signal = runtime / "stop"
lock = (runtime / "lock").open("a+b")


def locked():
    try:
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        return True
    return False


if sys.argv[1] == "stop":
    if locked():
        signal.touch()
        for _ in range(100):
            time.sleep(0.1)
            if not locked():
                break
        else:
            sys.exit("Stop timed out. Check the start window.")
    print("EnerSense stopped.")
    sys.exit()
if locked():
    sys.exit("Already started. Use stop.bat first.")
signal.unlink(missing_ok=True)
vite = root / "frontend/node_modules/vite/bin/vite.js"
if not vite.exists() or not shutil.which("node"):
    sys.exit("Install Node and run setup.bat.")
for port in [8000, 5173]:
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            sys.exit(f"Port {port} unavailable. No processes stopped.")
children = []
try:
    for cmd, cwd in [
        (
            [
                sys.executable,
                "-m",
                "uvicorn",
                "backend.app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                "8000",
                "--no-access-log",
            ],
            root,
        ),
        (
            [
                "node",
                str(vite),
                "--host",
                "127.0.0.1",
                "--port",
                "5173",
                "--strictPort",
                "--logLevel",
                "warn",
            ],
            root / "frontend",
        ),
    ]:
        children.append(subprocess.Popen(cmd, cwd=cwd))
        url = (
            "http://127.0.0.1:8000/health"
            if len(children) == 1
            else "http://127.0.0.1:5173/api/v1/auth/setup"
        )
        for _ in range(150):
            if signal.exists():
                sys.exit()
            if any(p.poll() is not None for p in children):
                sys.exit("Startup failed. Check dependencies with setup.bat.")
            try:
                with urllib.request.urlopen(url, timeout=1) as resp:
                    resp.read()
                break
            except OSError:
                time.sleep(0.2)
        else:
            sys.exit("Startup timed out.")
    print(
        "Ready at http://127.0.0.1:5173 - leave open, use stop.bat or Ctrl+C to stop.",
        flush=True,
    )
    while not signal.exists():
        if any(p.poll() != None for p in children):
            sys.exit("Service exited unexpectedly.")
        time.sleep(0.25)
except KeyboardInterrupt:
    pass
finally:
    for p in children:
        if p.poll() is None:
            p.terminate()
    for p in children:
        p.wait()
