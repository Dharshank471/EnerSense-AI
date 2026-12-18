"""Single-worker local deployment using the compiled frontend."""

from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from .main import app
from .config import ROOT

dist = ROOT / "frontend/dist"
if not (dist / "index.html").is_file():
    raise RuntimeError("Build the client with npm.cmd --prefix frontend run build")
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)
app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")


@app.get("/app", include_in_schema=False)
def ui():
    return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})
