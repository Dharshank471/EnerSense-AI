import { Campus, Validation, Meter } from "./pages/Research";
import Maintenance from "./pages/Maintenance";
import { Forecast, Detections } from "./pages/Models";
import Engineering from "./pages/Engineering";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Zap,
  LayoutDashboard,
  Building2,
  Cpu,
  Radio,
  SlidersHorizontal,
  LogOut,
  ChartSpline,
  ScanLine,
  Wrench,
  FlaskConical,
  FileUp,
  Database,
  Shield,
  Activity,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { api } from "./services/api";
import "./style.css";
type Row = Record<string, any>;
const pages = [
  "Dashboard",
  "Buildings",
  "Devices",
  "Live monitoring",
  "Simulator",
  "Account",
  "Data Engineering",
  "Energy Forecast",
  "Fault Detection",
  "Maintenance",
  "Validation",
  "Meter CSV",
];
const icons = [
  LayoutDashboard,
  Building2,
  Cpu,
  Radio,
  SlidersHorizontal,
  Shield,
  Database,
  ChartSpline,
  ScanLine,
  Wrench,
  FlaskConical,
  FileUp,
];
const types = ["buildings", "floors", "rooms", "devices"];
const faults = [
  "Excessive power consumption",
  "AC malfunction",
  "Offline sensor",
  "Stuck sensor",
  "Unexpected nighttime usage",
  "High temperature",
];
const brand = (
  <div className="brand">
    <Zap fill="currentColor" /> EnerSense <strong>AI</strong>
  </div>
);
function App() {
  const [session, login] = useState(sessionStorage.token),
    [setup, configure] = useState<boolean>(),
    [page, go] = useState(0),
    [error, fail] = useState(""),
    [data, set] = useState<Row>(),
    [level, tab] = useState(0),
    [edit, select] = useState<Row>({}),
    [device, pick] = useState(0);
  const role = sessionStorage.role,
    admin = role === "Administrator",
    manage = admin || role === "Building Manager";
  async function run(fn: () => Promise<void>) {
    fail("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  async function refresh() {
    const paths = [
      ...types,
      "dashboard/summary",
      "simulator/status",
      "sensors/latest",
      "dashboard/power",
      "project-info",
      "ml/campus",
    ];
    const [
      buildings,
      floors,
      rooms,
      devices,
      summary,
      status,
      latest,
      history,
      info,
      campus,
    ] = await Promise.all(paths.map((p) => api(p)));
    set({
      buildings,
      floors,
      rooms,
      devices,
      summary,
      status,
      latest,
      history,
      info,
      campus,
    });
  }
  useEffect(() => {
    if (!session) {
      run(async () => configure((await api("auth/setup")).required));
      return;
    }
    run(refresh);
    let disposed = false;
    let socket: WebSocket | undefined;
    let retry: number | undefined;
    function connect() {
      const protocol = location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(
        protocol + "://" + location.host + "/api/v1/dashboard/live",
      );
      socket = ws;
      ws.onopen = () => ws.send(session);
      ws.onmessage = (event) => {
        const update = JSON.parse(event.data);
        set((old) => (old ? { ...old, ...update } : old));
      };
      ws.onclose = (event) => {
        if (disposed) return;
        if (event.code === 1008) {
          logout();
          return;
        }
        refresh().catch((e) => fail(e.message));
        retry = window.setTimeout(connect, 5000);
      };
    }
    connect();
    const sync = () => run(refresh);
    window.addEventListener("focus", sync);
    return () => {
      disposed = true;
      window.removeEventListener("focus", sync);
      window.clearTimeout(retry);
      socket?.close();
    };
  }, [session]);
  function submit(fn: (v: Row) => Promise<void>) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(e.currentTarget));
      run(() => fn(v));
    };
  }
  function logout() {
    sessionStorage.clear();
    location.reload();
  }
  const alert = error && (
    <p role="alert" className="bad">
      {error}
    </p>
  );
  if (!session)
    return (
      <main className="welcome">
        <form
          className="panel login"
          onSubmit={submit(async (v) => {
            if (setup) {
              await api("auth/setup", "POST", v);
              configure(false);
            }
            const result = await api("auth/login", "POST", v);
            Object.assign(sessionStorage, result);
            login(result.token);
          })}
        >
          {brand}
          <h1>
            {setup === undefined
              ? "Connecting…"
              : setup
                ? "Create administrator"
                : "Welcome back"}
          </h1>
          <p>
            {setup
              ? "Set up the first account with at least 12 password characters."
              : "Sign in to monitor building energy."}
          </p>
          <label>
            Username
            <input name="username" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              type="password"
              name="password"
              minLength={setup ? 12 : 1}
              required
            />
          </label>
          {alert}
          <button disabled={setup === undefined}>
            {setup ? "Create account" : "Sign in"}
          </button>
          {error && (
            <button type="button" onClick={() => location.reload()}>
              Retry
            </button>
          )}
        </form>
      </main>
    );
  if (!data) return <main>{alert || "Loading…"}</main>;
  const { summary: s, status: st, latest, devices, history } = data;
  const name = (k: string, id: number) =>
    data[k].find((x: Row) => x.id === id)?.name;
  const label = (d: Row) => name("rooms", d.room_id) + " / " + d.name;
  const idx = page === 2 ? 3 : level,
    key = types[idx],
    parent = types[idx - 1],
    field = parent?.slice(0, -1) + "_id";
  const series: Record<string, number> = {};
  for (const r of history)
    series[r.timestamp] = (series[r.timestamp] || 0) + r.power_kw;
  const chart = Object.entries(series)
    .reverse()

    .map(([t, p]) => ({
      time: new Date(t + "Z").toLocaleTimeString(),
      kW: +p.toFixed(3),
    }));
  const command = (path: string, v?: Row) =>
    run(async () => {
      await api("simulator/" + path, "POST", v);
      await refresh();
    });
  const chooser = (
    <select
      aria-label="Device"
      value={device}
      onChange={(e) => pick(+e.target.value)}
    >
      <option value={0}>All devices</option>
      {devices.map((d: Row) => (
        <option key={d.id} value={d.id}>
          {label(d)}
        </option>
      ))}
    </select>
  );
  const table = (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {[
              "Device",
              "Status",
              "Power (kW)",
              "Energy (Wh)",
              "V",
              "A",
              "PF",
              "°C",
              "RH %",
              "People",
              "Local time",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {latest
            .filter((r: Row) => page === 0 || !device || device === r.device_id)
            .map((r: Row) => (
              <tr key={r.id}>
                <td>
                  {label(devices.find((d: Row) => d.id === r.device_id) || {})}
                </td>
                <td
                  className={["On", "Off"].includes(r.status) ? "good" : "bad"}
                >
                  {r.status}
                </td>
                {[
                  r.power_kw,
                  r.energy_kwh * 1000,
                  r.voltage,
                  r.current,
                  r.power_factor,
                  r.temperature,
                  r.humidity,
                  r.occupancy,
                ].map((n, i) => (
                  <td key={i}>{n.toFixed(i < 2 ? 4 : 2)}</td>
                ))}
                <td>{new Date(r.timestamp + "Z").toLocaleString()}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {!latest.length && (
        <p>Start the simulator to collect the first readings.</p>
      )}
    </div>
  );
  return (
    <div className="shell">
      <aside>
        {brand}
        <nav>
          {[0, 3, 4, 8, 9, 1, 2, 6, 7, 10, 11, 5].map((i) => {
            if (i === 11 && role === "Viewer") return null;
            const p = pages[i];
            const Icon = icons[i];
            return (
              <button
                key={p}
                className={i === page ? "active" : ""}
                onClick={() => {
                  go(i);
                  window.scrollTo(0, 0);
                  select({});
                  fail("");
                }}
              >
                <Icon size={18} />
                {p}
              </button>
            );
          })}
        </nav>
        <div className="identity">
          {sessionStorage.username}
          <p>{role}</p>
          <button
            onClick={() =>
              run(async () => {
                await api("auth/logout", "POST");
                logout();
              })
            }
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <small>{data.info.team} / ENERGY OPERATIONS</small>
            <h1>{pages[page]}</h1>
          </div>
          {page === 10 ? (
            <span>External and simulated experiments</span>
          ) : page === 11 ? (
            <span>Isolated import</span>
          ) : page === 6 || page === 7 ? (
            <span className="good">UCI 374 · Residential</span>
          ) : (
            <span className={st.error ? "bad" : st.running ? "good" : ""}>
              ● Simulated ·{" "}
              {st.error ? "Error" : st.running ? "Running" : "Stopped"}
            </span>
          )}
        </header>
        {page === 10 && <Validation />}
        {page === 11 && <Meter />}
        {page === 9 && <Maintenance tick={latest[0]?.timestamp} />}
        {page === 7 && <Forecast />}
        {page === 8 && <Detections tick={latest[0]?.timestamp} />}
        {page === 6 && <Engineering admin={admin} />}
        {alert}
        {page === 0 && (
          <>
            <div className="cards">
              {[
                ["Current load", chart.at(-1)?.kW ?? "—", "kW"],
                ["Total energy", s.energy_kwh.toFixed(3), "kWh"],
                ["Devices", s.devices, s.rooms + " rooms"],
                ["Active detections", s.faults, s.buildings + " buildings"],
              ].map(([title, n, u], i) => (
                <section key={title}>
                  <p>{title}</p>
                  <b className={i === 3 && n ? "bad" : ""}>{n}</b> {u}
                </section>
              ))}
            </div>
            <div
              className={"operations-strip " + (s.faults ? "attention" : "")}
            >
              <div>
                <h2>{s.faults ? "Device alerts" : "Operations"}</h2>
                <p>
                  {s.faults
                    ? "Review detected issues and claim tickets."
                    : "Review tickets and download PDF or Excel reports."}
                </p>
              </div>
              <button onClick={() => go(9)}>
                <Wrench size={16} />
                Open maintenance
              </button>
            </div>
            <Campus items={data.campus ?? []} running={st.running} />
            <section>
              <h2>
                <Activity /> Power demand
              </h2>
              <p>All buildings · recent samples (kW)</p>
              {chart.length ? (
                <ResponsiveContainer width="100%" height={245}>
                  <AreaChart data={chart}>
                    <defs>
                      <linearGradient id="load" x1="0" y1="0" x2="0" y2="1">
                        <stop stopColor="#18ddff" stopOpacity=".45" />
                        <stop
                          offset="100%"
                          stopColor="#146eff"
                          stopOpacity=".02"
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="#23344b" />
                    <XAxis dataKey="time" minTickGap={35} />
                    <YAxis width={38} />
                    <Tooltip contentStyle={{ background: "#102039" }} />
                    <Area
                      dataKey="kW"
                      stroke="#29dbff"
                      strokeWidth={3}
                      fill="url(#load)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <button onClick={() => go(4)}>Open simulator</button>
              )}
            </section>
          </>
        )}
        {(page === 0 || page === 3) && (
          <section>
            <h2>Latest readings</h2>
            {page === 3 && chooser}
            {table}
          </section>
        )}
        {(page === 1 || page === 2) && (
          <section>
            {page === 1 && (
              <div className="row">
                {types.slice(0, 3).map((k, i) => (
                  <button
                    className={level === i ? "" : "secondary"}
                    key={k}
                    onClick={() => {
                      tab(i);
                      select({});
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
            {manage && (
              <form
                key={key + edit.id}
                className="row"
                onSubmit={submit(async (v) => {
                  await api(
                    key + (edit.id ? "/" + edit.id : ""),
                    edit.id ? "PUT" : "POST",
                    v,
                  );
                  select({});
                  await refresh();
                })}
              >
                <input
                  name="name"
                  placeholder="Name"
                  required
                  defaultValue={edit.name}
                />
                {idx > 0 && (
                  <select name={field} required defaultValue={edit[field]}>
                    {data[parent].map((p: Row) => (
                      <option key={p.id} value={p.id}>
                        {p.name} #{p.id}
                      </option>
                    ))}
                  </select>
                )}
                {idx === 3 && (
                  <>
                    <select name="kind" defaultValue={edit.kind}>
                      {[
                        "AC",
                        "Light",
                        "Fan",
                        "Computer",
                        "Server",
                        "Smart meter",
                      ].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min=".1"
                      step=".1"
                      name="watts"
                      placeholder="Rated watts"
                      required
                      defaultValue={edit.watts}
                    />
                  </>
                )}
                <button>{edit.id ? "Save" : "Add"}</button>
                {edit.id && (
                  <button type="button" onClick={() => select({})}>
                    Cancel
                  </button>
                )}
              </form>
            )}
            {data[key].map((r: Row) => (
              <div className="record" key={r.id}>
                <div>
                  #{r.id}　{r.name}
                  <p>
                    {idx > 0 && name(parent, r[field])}{" "}
                    {r.kind && r.kind + " · " + r.watts + " W"}
                  </p>
                </div>
                {manage && (
                  <>
                    <button
                      onClick={() => {
                        select(r);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="bad"
                      onClick={() =>
                        confirm("Delete " + r.name + "?") &&
                        run(async () => {
                          await api(key + "/" + r.id, "DELETE");
                          await refresh();
                        })
                      }
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            ))}
          </section>
        )}
        {page === 4 && (
          <section>
            <h2>Virtual IoT simulator</h2>
            <p>
              Simulated readings every five seconds. Faults affect the next
              sample.
            </p>
            {role !== "Viewer" && (
              <>
                <button onClick={() => command(st.running ? "stop" : "start")}>
                  {st.running ? "Stop" : "Start"} simulator
                </button>
                <form
                  className="row"
                  onSubmit={submit(async (v) => {
                    await command("inject-fault", { ...v, device_id: device });
                  })}
                >
                  {chooser}
                  <select name="kind">
                    {faults.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                  <button disabled={!device}>Inject fault</button>
                  <button
                    type="button"
                    onClick={() =>
                      command(
                        "restore" + (device ? "?device_id=" + device : ""),
                      )
                    }
                  >
                    Restore {device ? "device" : "all"}
                  </button>
                </form>
              </>
            )}
            {st.faults.map((f: Row) => (
              <p className="bad" key={f.id}>
                {name("devices", f.device_id)} #{f.device_id} · {f.kind}
              </p>
            ))}
          </section>
        )}
        {page === 5 && (
          <section>
            <h2>Change password</h2>
            <form
              className="row"
              onSubmit={submit(async (v) => {
                await api("auth/password", "POST", v);
                logout();
              })}
            >
              <input
                required
                type="password"
                name="current"
                placeholder="Current password"
              />
              <input
                required
                type="password"
                name="password"
                placeholder="New password"
                minLength={12}
              />
              <button>Change and sign out</button>
            </form>
            {admin && (
              <>
                <h2>Add user</h2>
                <form
                  className="row"
                  onSubmit={submit(async (v) => {
                    await api("users", "POST", v);
                    window.alert("Account created");
                  })}
                >
                  <input required name="username" placeholder="Username" />
                  <input
                    required
                    type="password"
                    name="password"
                    minLength={12}
                    placeholder="Password"
                  />
                  <select name="role">
                    {[
                      "Viewer",
                      "Maintenance Engineer",
                      "Building Manager",
                      "Administrator",
                    ].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                  <button>Create</button>
                </form>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
