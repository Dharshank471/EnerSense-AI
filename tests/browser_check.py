import subprocess, os, sys, time, tempfile, urllib.request, json, secrets
from pathlib import Path
from websockets.sync.client import connect


def wait_for(fn):
    for _ in range(140):
        try:
            result = fn()
            if result:
                return result
        except OSError:
            pass
        time.sleep(0.3)
    raise TimeoutError("Browser check timed out")


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    env = dict(os.environ, DATABASE_URL="sqlite:///" + tmp + "/check.db")
    import shutil

    raw = Path("datasets/raw/energydata_complete.csv")
    (Path(tmp) / raw).parent.mkdir(parents=True)
    shutil.copyfile(raw, Path(tmp) / raw)
    env["CHECK_ROOT"] = tmp
    code = """import uvicorn,os
from pathlib import Path
from backend.app.deploy import app
from backend.app.routes import engineering
from fastapi.staticfiles import StaticFiles
engineering.ROOT=Path(os.environ["CHECK_ROOT"])

uvicorn.run(app,host="127.0.0.1",port=18673,access_log=False)
"""
    launcher = subprocess.Popen([sys.executable, "-c", code], env=env)
    browser = None
    try:
        wait_for(
            lambda: (
                launcher.poll() is None
                and urllib.request.urlopen("http://127.0.0.1:18673/health").read()
            )
        )
        assert launcher.poll() is None
        browser = subprocess.Popen(
            [
                r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                "--headless=new",
                "--no-first-run",
                "--disable-background-networking",
                "--remote-debugging-port=0",
                "--user-data-dir=" + tmp + "/profile",
                "http://127.0.0.1:18673/app",
            ],
            stderr=subprocess.DEVNULL,
        )
        port = wait_for(
            lambda: (
                (Path(tmp) / "profile/DevToolsActivePort").read_text().splitlines()[0]
            )
        )

        def page():
            return next(
                (
                    t["webSocketDebuggerUrl"]
                    for t in json.load(
                        urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list")
                    )
                    if t["url"].startswith("http://127.0.0.1:18673/")
                ),
                None,
            )

        with connect(wait_for(page), proxy=None) as ws:

            def js(expr):
                ws.send(
                    json.dumps(
                        dict(
                            id=1,
                            method="Runtime.evaluate",
                            params=dict(expression=expr, returnByValue=True),
                        )
                    )
                )
                while True:
                    answer = json.loads(ws.recv(timeout=15))
                    if answer.get("id") == 1:
                        return answer["result"]["result"].get("value")

            def click(label):
                wait_for(
                    lambda: js(
                        f"[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='{label}')?.innerText"
                    )
                )
                js(
                    f"[...document.querySelectorAll('button')].find(b=>b.innerText.trim()==='{label}').click()"
                )

            try:
                wait_for(
                    lambda: js("document.body.innerText.includes('Create account')")
                )
                js(
                    "document.querySelector('[name=username]').value='trial';document.querySelector('[name=password]').value='"
                    + secrets.token_hex(16)
                    + "'"
                )
                click("Create account")
                click("Validation")
                wait_for(
                    lambda: js(
                        "document.body.innerText.includes('203,291') && document.body.innerText.includes('80.38%')"
                    )
                )
                click("Meter CSV")
                js(
                    "let transfer=new DataTransfer(); transfer.items.add(new File(['timestamp,power_kw'+String.fromCharCode(10)+'2026-01-01T00:00Z,2'+String.fromCharCode(10)+'2026-01-01T00:30Z,3'],'test.csv',{type:'text/csv'})); let meter=document.querySelector('input[type=file]');meter.files=transfer.files;meter.dispatchEvent(new Event('change',{bubbles:true}))"
                )
                wait_for(lambda: js("document.body.innerText.includes('1.0000')"))
                print("External validation and meter analysis passed")
                click("Energy Forecast")
                wait_for(
                    lambda: js(
                        "document.body.innerText.includes('26.72') && document.querySelectorAll('.recharts-line').length>=2"
                    )
                )
                js(
                    "let sel=document.querySelector('main select');sel.value='XGBoost';sel.dispatchEvent(new Event('change',{bubbles:true}))"
                )
                wait_for(lambda: js("document.body.innerText.includes('393.7 Wh')"))
                print("Forecast comparison passed")
                click("Simulator")
                click("Start simulator")
                wait_for(
                    lambda: js("document.body.innerText.includes('Stop simulator')")
                )
                js(
                    "let dev=document.querySelector('main select');dev.selectedIndex=1;dev.dispatchEvent(new Event('change',{bubbles:true}))"
                )
                wait_for(
                    lambda: js(
                        "[...document.querySelectorAll('button')].some(b=>b.innerText==='Inject fault' && !b.disabled)"
                    )
                )
                click("Inject fault")
                wait_for(lambda: js("!!document.querySelector('main p.bad')"))
                click("Fault Detection")
                wait_for(
                    lambda: js(
                        "document.querySelector('td.bad')?.innerText==='Excessive power consumption'"
                    )
                )
                click("Show flagged only")
                wait_for(
                    lambda: js("document.querySelector('table tbody').rows.length===1")
                )
                print("Live detection and filtering passed")
                click("Dashboard")
                wait_for(lambda: js("!!document.querySelector('.campus .projection')"))
                print("Live forecast passed")
                click("Open maintenance")
                click("Claim")
                wait_for(
                    lambda: js(
                        "document.querySelector('tbody').innerText.includes('In progress')"
                    )
                )
                click("Simulator")
                click("Restore device")
                click("Maintenance")
                click("Resolve")
                wait_for(
                    lambda: js(
                        "document.querySelector('tbody').innerText.includes('Resolved')"
                    )
                )
                js(
                    "window.files={};HTMLAnchorElement.prototype.click=function(){fetch(this.href).then(r=>r.blob()).then(b=>window.files[this.download]=b.size)}"
                )
                click("Download PDF")
                wait_for(lambda: js("window.files['EnerSense-report.pdf']>1000"))
                click("Download Excel")
                wait_for(lambda: js("window.files['EnerSense-report.xlsx']>1000"))
                print("Resolved and generated", js("window.files"))
                ws.send(
                    json.dumps(
                        dict(
                            id=3,
                            method="Emulation.setDeviceMetricsOverride",
                            params=dict(
                                width=390, height=844, deviceScaleFactor=1, mobile=True
                            ),
                        )
                    )
                )
                wait_for(lambda: js("innerWidth===390"))
                for item in [
                    "Dashboard",
                    "Validation",
                    "Maintenance",
                    "Fault Detection",
                    "Energy Forecast",
                    "Data Engineering",
                    "Meter CSV",
                    "Simulator",
                    "Live monitoring",
                    "Account",
                    "Buildings",
                    "Devices",
                ]:
                    click(item)
                    time.sleep(0.45)
                    assert js(
                        "document.documentElement.scrollWidth<=window.innerWidth"
                    ), item
                print("Mobile viewport width passed")
                click("Sign out")
                wait_for(lambda: js("document.body.innerText.includes('Welcome back')"))
                print("Sign out passed")
            except Exception:
                print(js("document.body.innerText.slice(0,300)"))
                raise
            finally:
                ws.send(json.dumps(dict(id=2, method="Browser.close")))
    finally:
        if browser:
            try:
                browser.wait(timeout=15)
            except subprocess.TimeoutExpired:
                browser.terminate()
        if launcher.poll() is None:
            launcher.terminate()
            launcher.wait(timeout=15)
