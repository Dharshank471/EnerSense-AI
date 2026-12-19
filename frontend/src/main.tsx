import { Meter } from "./pages/Meter";
import { Validation } from "./pages/Research";
import Maintenance from "./pages/Maintenance";
import { Forecast, Detections } from "./pages/Models";
import Engineering from "./pages/Engineering";
import Dashboard, { useTrendHistory } from "./pages/Dashboard";
import { Readings, type Row, Badge } from "./components/Data";
import { moveRow } from "./components/Triage";
import Auth, { Password } from "./components/Auth";
import Shell, { useTheme } from "./layouts/Shell";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./services/api";
import "@fontsource-variable/ibm-plex-sans";
import "./style.css";
const types = ["buildings", "floors", "rooms", "devices"];
const faults = [
  "Excessive power consumption",
  "AC malfunction",
  "Offline sensor",
  "Stuck sensor",
  "Unexpected nighttime usage",
  "High temperature",
];
function App() {
  const [session, login] = useState(sessionStorage.token),
    [setup, configure] = useState<boolean>(),
    [page, go] = useState(0),
    [ticketDevice, reviewDevice] = useState<number>(),
    [error, fail] = useState(""),
    [data, set] = useState<Row>(),
    [level, tab] = useState(0),
    [edit, select] = useState<Row>({}),
    [device, pick] = useState(0);
  const theme = useTheme();
  const [connected, connection] = useState(false);
  const [reconnectAttempt, reconnect] = useState(0);
  const trend = useTrendHistory(data);
  function navigate(i: number, deviceId?: number) {
    reviewDevice(i === 9 ? deviceId : undefined);
    go(i);
    window.scrollTo(0, 0);
    select({});
    fail("");
  }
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
        if (disposed) return;
        const update = JSON.parse(event.data);
        connection(ws.readyState === WebSocket.OPEN);
        set((old) => (old ? { ...old, ...update } : old));
      };
      ws.onclose = (event) => {
        if (disposed) return;
        connection(false);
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
  }, [session, reconnectAttempt]);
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
      <Auth
        setup={setup}
        theme={theme}
        alert={alert}
        submit={submit(async (v) => {
          if (setup) {
            await api("auth/setup", "POST", v);
            configure(false);
          }
          const result = await api("auth/login", "POST", v);
          Object.assign(sessionStorage, result);
          login(result.token);
        })}
      />
    );
  if (!data)
    return (
      <main>
        {error ? (
          <>
            {alert}
            <button onClick={() => run(refresh)}>Retry loading campus</button>
          </>
        ) : (
          <p role="status">Loading campus readings…</p>
        )}
      </main>
    );
  const { status: st, latest, devices } = data;
  const name = (k: string, id: number) =>
    data[k].find((x: Row) => x.id === id)?.name;
  const label = (d: Row) => name("rooms", d.room_id) + " / " + d.name;
  const idx = page === 2 ? 3 : level,
    key = types[idx],
    parent = types[idx - 1],
    field = parent?.slice(0, -1) + "_id";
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
  return (
    <Shell
      page={page}
      navigate={navigate}
      team={data.info.team}
      count={data.summary.faults}
      connected={connected}
      reconnect={() => reconnect((n) => n + 1)}
      theme={theme}
      signout={() =>
        run(async () => {
          await api("auth/logout", "POST");
          logout();
        })
      }
    >
      {page === 10 && <Validation />}
      {page === 11 && <Meter />}
      {page === 9 && (
        <Maintenance
          data={data}
          tick={latest[0]?.timestamp}
          deviceId={ticketDevice}
          clearDevice={() => reviewDevice(undefined)}
        />
      )}
      {page === 7 && <Forecast />}
      {page === 8 && (
        <Detections
          data={data}
          tick={latest[0]?.timestamp}
          review={(id) => navigate(9, id)}
        />
      )}
      {page === 6 && <Engineering admin={admin} />}
      {alert}
      {page === 0 && (
        <Dashboard
          data={data}
          navigate={navigate}
          history={trend}
          connected={connected}
          jump={(id) => {
            pick(id);
            navigate(3);
          }}
        />
      )}
      {page === 3 && (
        <section>
          <header className="filter-bar">
            <div>
              <h2>Latest readings</h2>
              <p>Simulated campus · Sample times in IST</p>
            </div>
            {chooser}
          </header>
          <Readings
            key={device}
            data={data}
            rows={latest.filter((r: Row) => !device || device === r.device_id)}
          />
        </section>
      )}
      {(page === 1 || page === 2) && (
        <section>
          {page === 1 && (
            <div className="segments tabs">
              {types.slice(0, 3).map((k, i) => (
                <button
                  aria-pressed={level === i}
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
                aria-label="Name"
                name="name"
                placeholder="Name"
                required
                defaultValue={edit.name}
              />
              {idx > 0 && (
                <select
                  aria-label={parent}
                  name={field}
                  required
                  defaultValue={edit[field]}
                >
                  {data[parent].map((p: Row) => (
                    <option key={p.id} value={p.id}>
                      {p.name} #{p.id}
                    </option>
                  ))}
                </select>
              )}
              {idx === 3 && (
                <>
                  <select
                    aria-label="Device type"
                    name="kind"
                    defaultValue={edit.kind}
                  >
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
                    aria-label="Rated watts"
                    name="watts"
                    placeholder="Rated watts"
                    required
                    defaultValue={edit.watts}
                  />
                </>
              )}
              <button>{edit.id ? "Save" : "Add"}</button>
              {edit.id && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => select({})}
                >
                  Cancel
                </button>
              )}
            </form>
          )}
          <header className="filter-bar">
            <h2 className="capitalize">{key}</h2>
            <span className="context">{data[key].length} records</span>
          </header>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Name</th>
                  {idx > 0 && (
                    <th className="capitalize">{parent.slice(0, -1)}</th>
                  )}
                  {idx === 3 && (
                    <>
                      <th>Type</th>
                      <th className="number">Rating (W)</th>
                    </>
                  )}
                  {manage && <th className="number">Actions</th>}
                </tr>
              </thead>
              <tbody onKeyDown={moveRow}>
                {data[key].map((r: Row, i: number) => (
                  <tr key={r.id} tabIndex={i === 0 ? 0 : -1}>
                    <td>
                      <code>#{r.id}</code>
                    </td>
                    <td>{r.name}</td>
                    {idx > 0 && <td>{name(parent, r[field])}</td>}
                    {idx === 3 && (
                      <>
                        <td>{r.kind}</td>
                        <td className="number">{r.watts}</td>
                      </>
                    )}
                    {manage && (
                      <td>
                        <div className="actions">
                          <button
                            className="link"
                            onClick={() => {
                              select(r);
                              window.scrollTo(0, 0);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="link"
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
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {page === 4 && (
        <section>
          <header>
            <h2>Virtual IoT simulator</h2>
            <Badge tone={st.error ? "bad" : st.running ? "good" : "neutral"}>
              {st.error ? "Error" : st.running ? "Running" : "Stopped"}
            </Badge>
          </header>
          {st.error && <p role="alert">{st.error}</p>}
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
                <select aria-label="Fault scenario" name="kind">
                  {faults.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
                <button disabled={!device}>Inject fault</button>
                <button
                  className="secondary"
                  type="button"
                  onClick={() =>
                    command("restore" + (device ? "?device_id=" + device : ""))
                  }
                >
                  Restore {device ? "device" : "all"}
                </button>
              </form>
            </>
          )}
          {st.faults.map((f: Row) => (
            <p className="bad notice" key={f.id}>
              {name("devices", f.device_id)} #{f.device_id} · {f.kind}
            </p>
          ))}
        </section>
      )}
      {page === 5 && (
        <div className="account-grid">
          <section>
            <h2>Change password</h2>
            <p>Choose a new password of at least 12 characters.</p>
            <form
              className="stack"
              onSubmit={submit(async (v) => {
                await api("auth/password", "POST", v);
                logout();
              })}
            >
              <Password label="Current password" name="current" />
              <Password label="New password" create />
              <button>Change and sign out</button>
            </form>
          </section>
          {admin && (
            <section>
              <h2>Add user</h2>
              <p>Create an account with its own access level.</p>
              <form
                className="stack"
                onSubmit={submit(async (v) => {
                  await api("users", "POST", v);
                  window.alert("Account created");
                })}
              >
                <label>
                  Username
                  <input name="username" autoComplete="username" required />
                </label>
                <Password create />
                <label>
                  Role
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
                </label>
                <button>Create</button>
              </form>
            </section>
          )}
        </div>
      )}
    </Shell>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
