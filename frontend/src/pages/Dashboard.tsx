import { CampusStrip } from "../components/CampusStrip";
import { Scope, ExportScope } from "../components/Scope";
import { useState, useEffect, useRef } from "react";
import {
  Building2,
  ChevronDown,
  Download,
  ArrowRight,
  Activity,
  CalendarDays,
} from "lucide-react";
import { api } from "../services/api";
import { ist, parseIstInput, timestampMs } from "../services/time";
import { Campus } from "./Research";
import { ReportButtons, type Ticket } from "./Maintenance";
import {
  type Row,
  locationOf,
  Metric,
  Readings,
  Badge,
} from "../components/Data";
import Trend from "../charts/Trend";

type Sample = {
  time: number;
  byBuilding: Map<number, { kw: number; wh: number }>;
};
type Frame = { time: number; estimates: Row[] };
function samples(rows: Row[]) {
  const frames = new Map<number, Sample>();
  for (const r of rows) {
    const time = timestampMs(r.timestamp);
    if (!frames.has(time)) frames.set(time, { time, byBuilding: new Map() });
    const group = frames.get(time)!.byBuilding;
    const prev = group.get(r.building_id) ?? { kw: 0, wh: 0 };
    group.set(r.building_id, {
      kw: prev.kw + r.power_kw,
      wh: prev.wh + r.energy_kwh * 1000,
    });
  }
  return [...frames.values()].sort((a, b) => a.time - b.time);
}
// Retain only values actually received. The server supplies one forecast per building.
export function useTrendHistory(data?: Row) {
  const [readings, setReadings] = useState<Sample[]>([]);
  const [forecasts, setForecasts] = useState<Frame[]>([]);
  const ready = !!data;
  useEffect(() => {
    if (!ready) return;
    let active = true;
    api("sensors/history?limit=5000")
      .then((rows: Row[]) => {
        if (!active) return;
        const previous = samples(rows);
        if (rows.length === 5000) previous.shift(); // The oldest group may be incomplete.
        setReadings((now) =>
          [...new Map([...previous, ...now].map((x) => [x.time, x])).values()]
            .sort((a, b) => a.time - b.time)
            .slice(-60),
        );
      })
      .catch(() => {
        /* Continue with the dashboard stream when history is unavailable. */
      });
    return () => {
      active = false;
    };
  }, [ready]);
  useEffect(() => {
    if (!data) return;
    const frame = samples(data.latest).at(-1);
    if (frame)
      setReadings((old) =>
        old.at(-1)?.time === frame.time ? old : [...old, frame].slice(-60),
      );
    if (data.campus.length) {
      const time = timestampMs(data.campus[0].target);
      const estimates = data.campus.filter(
        (c: Row) => timestampMs(c.target) === time,
      );
      setForecasts((old) =>
        old.at(-1)?.time === time
          ? old
          : [...old, { time, estimates }].slice(-60),
      );
    }
  }, [data]);
  return { readings, forecasts };
}
function TrendPanel({
  data,
  history,
  building,
}: {
  data: Row;
  history: ReturnType<typeof useTrendHistory>;
  building: number;
}) {
  const [minutes, range] = useState(5),
    [energy, mode] = useState(false),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const series = new Map<number, number>();
  if (!building && !energy) {
    for (const r of data.history) {
      const time = timestampMs(r.timestamp);
      series.set(time, (series.get(time) ?? 0) + r.power_kw);
    }
  } else {
    for (const frame of history.readings) {
      const parts = Array.from(frame.byBuilding).filter(
        ([id]) => !building || building === id,
      );
      if (parts.length)
        series.set(
          frame.time,
          parts.reduce((n, [, p]) => n + (energy ? p.wh : p.kw), 0),
        );
    }
  }
  const chart: Row[] = Array.from(series, ([time, p]) => ({
    time,
    actual: +p.toFixed(3),
  })).sort((a, b) => a.time - b.time);
  const end = chart.at(-1)?.time;
  const cutoff = minutes
    ? end - minutes * 60000
    : from
      ? parseIstInput(from)
      : -Infinity;
  const until = !minutes && to ? parseIstInput(to) + 999 : Infinity;
  // Use the API's two-second target matching tolerance for display alignment.
  for (const frame of history.forecasts) {
    if (end === undefined || frame.time < cutoff || frame.time > end + 7000)
      continue;
    const estimates = frame.estimates.filter(
      (c) => !building || c.id === building,
    );
    if (!estimates.length) continue;
    const forecast = estimates.reduce((v, c) => v + (energy ? c.wh : c.kw), 0);
    const match = chart.find(
      (p) => Math.abs(p.time - frame.time) <= 2000 && p.actual !== undefined,
    );
    if (match) match.forecast = forecast;
    else chart.push({ time: frame.time, forecast });
  }
  const visible = chart
    .filter((p) => p.time >= cutoff && p.time <= until)
    .sort((a, b) => a.time - b.time);
  const actualCount = visible.filter((p) => p.actual !== undefined).length;
  const forecastCount = visible.filter((p) => p.forecast !== undefined).length;
  // Leave breaks in the trace when the simulator was stopped or samples are missing.
  const trace: Row[] = [];
  for (const point of visible) {
    const previous = trace.at(-1);
    if (previous && point.time - previous.time > 8000)
      trace.push({ time: (point.time + previous.time) / 2 });
    trace.push(point);
  }
  const unit = energy ? "Wh" : "kW";
  const first = visible.length ? ist(visible[0].time) : "";
  const last = visible.length ? ist(visible[visible.length - 1].time) : "";
  const period =
    first.slice(0, 10) === last.slice(0, 10)
      ? first + " – " + last.slice(11)
      : first + " – " + last;
  return (
    <section className="trend-panel">
      <header>
        <h2>{energy ? "Interval energy" : "Power demand"}</h2>
        <div className="control-group">
          <div className="segments">
            {["Power", "Energy"].map((s, i) => (
              <button
                key={s}
                aria-pressed={energy === !!i}
                onClick={() => mode(!!i)}
              >
                {s}
              </button>
            ))}
          </div>
          <label className="select-box">
            <CalendarDays />
            <select
              aria-label="Trend time range"
              value={minutes}
              onChange={(e) => range(+e.target.value)}
            >
              {[1, 3, 5].map((m) => (
                <option value={m} key={m}>
                  Last {m} min
                </option>
              ))}
              <option value={0}>Date range</option>
            </select>
          </label>
        </div>
      </header>
      {!minutes && (
        <div className="date-range">
          <label>
            From (IST)
            <input
              type="datetime-local"
              value={from}
              step="1"
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            To (IST)
            <input
              type="datetime-local"
              value={to}
              step="1"
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            className="link"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
          >
            Clear
          </button>
          <p>Filter the loaded trend only, up to 60 recent samples.</p>
        </div>
      )}
      {cutoff > until ? (
        <p role="alert">Choose an end time after the start time.</p>
      ) : visible.length ? (
        <>
          <Trend
            source="Campus Sim"
            window={`${actualCount} reading${actualCount === 1 ? "" : "s"} shown · 60-sample buffer · ${forecastCount} session forecast${forecastCount === 1 ? "" : "s"}`}
            data={trace}
            axis="time"
            actual="actual"
            prediction={forecastCount ? "forecast" : undefined}
            unit={unit}
            timeScale
            tick={(v) => ist(v).slice(11)}
            label={(v) => ist(v) + " IST"}
            height={224}
          />
          <p className="caption">
            {period} IST
            {energy ? " · 5 s target" : ""}
            {trace.length > visible.length &&
              " · Gaps indicate missing samples"}
          </p>
        </>
      ) : (
        <p className="empty">
          {chart.length
            ? "No recent samples in this range."
            : "Waiting for the first simulator sample."}
        </p>
      )}
    </section>
  );
}
function Distribution({ data, rows }: { data: Row; rows: Row[] }) {
  const [group, change] = useState("Type");
  const totals = new Map<string, number>();
  for (const r of rows) {
    const { device, floor, building } = locationOf(data, r.device_id);
    const label =
      group === "Type"
        ? device?.kind
        : group === "Floor"
          ? floor?.name + " #" + floor?.id
          : group === "Building"
            ? building?.name
            : device?.name + " #" + r.device_id;
    totals.set(label, (totals.get(label) || 0) + r.energy_kwh * 1000);
  }
  const items = [...totals].sort((a, b) => b[1] - a[1]);
  return (
    <section className="distribution">
      <header>
        <h2>Energy distribution</h2>
        <select
          aria-label="Group energy by"
          value={group}
          onChange={(e) => change(e.target.value)}
        >
          {["Type", "Device", "Floor", "Building"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </header>
      <Scope source="Campus Sim" window="Latest interval · Wh" />
      <div className="bars">
        {items.map(([key, value]) => (
          <div key={key}>
            <div>
              <span>{key}</span>
              <strong>{value.toFixed(3)}</strong>
            </div>
            <div className="track">
              <div
                style={{
                  width: (items[0][1] ? (value / items[0][1]) * 100 : 0) + "%",
                }}
              />
            </div>
          </div>
        ))}
        {!items.length && <p className="empty">No energy readings yet.</p>}
      </div>
    </section>
  );
}
function Export() {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details
      className="export"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          ref.current?.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>
        <Download />
        Export report
        <ChevronDown />
      </summary>
      <div>
        <ExportScope />
        <ReportButtons />
      </div>
    </details>
  );
}
type Props = {
  jump: (id: number) => void;
  connected: boolean;
  data: Row;
  navigate: (n: number, deviceId?: number) => void;
  history: ReturnType<typeof useTrendHistory>;
};
export default function Dashboard({
  data,
  navigate,
  history,
  jump,
  connected,
}: Props) {
  const [selected, pick] = useState(0),
    [tickets, setTickets] = useState<Ticket[]>(),
    [error, fail] = useState("");
  const building = data.buildings.some((b: Row) => b.id === selected)
    ? selected
    : 0;
  const { status: st, summary: s } = data;
  useEffect(() => {
    let active = true;
    api("maintenance")
      .then((t) => {
        if (active) {
          setTickets(t);
          fail("");
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [data.latest]);
  const belongs = (id: number) =>
    !building || locationOf(data, id).building?.id === building;
  const rows: Row[] = data.latest.filter(
    (r: Row) => !building || r.building_id === building,
  );
  const devices: Row[] = data.devices.filter((d: Row) => belongs(d.id));
  const rated = devices.reduce((sum, d) => sum + d.watts / 1000, 0);
  const incidents = tickets
    ?.filter((t) => belongs(t.device))
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.updated.localeCompare(a.updated),
    );
  const faults = building
    ? incidents?.filter((t) => t.active).length
    : s.faults;
  const load = building
    ? rows.length
      ? rows.reduce((v, r) => v + r.power_kw, 0)
      : null
    : data.history[0]?.power_kw;
  const running = connected && st.running && !st.error;
  const utilization = load != null && rated > 0 ? (100 * load) / rated : null;
  return (
    <>
      <div className="page-heading">
        <div className="title-group">
          <h1>Campus load</h1>
          <Badge tone={st.error ? "bad" : running ? "good" : "neutral"}>
            {!connected
              ? "Last snapshot"
              : st.error
                ? "Simulator error"
                : running
                  ? "Simulator running"
                  : "Simulator stopped"}
          </Badge>
        </div>
        <div className="control-group">
          <label className="select-box scope">
            <Building2 />
            <select
              aria-label="Dashboard building"
              value={building}
              onChange={(e) => pick(+e.target.value)}
            >
              <option value={0}>All buildings</option>
              {data.buildings.map((b: Row) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <Export />
        </div>
      </div>
      {connected && !running && (
        <div className="notice">
          <Activity />
          {st.error ||
            "Start the simulator to receive five-second campus readings."}
          <button className="link" onClick={() => navigate(4)}>
            Open simulator <ArrowRight />
          </button>
        </div>
      )}
      <div className="readout">
        <section
          className="load-gauge"
          aria-label="Load relative to rated power"
        >
          <div>
            <small>{running ? "Current power" : "Last power"}</small>
            <div className="amount">
              <b>{load?.toFixed(3) ?? "—"}</b> kW
            </div>
            <p>
              {rows.length
                ? ist(rows[0].timestamp).slice(11) + " IST"
                : "No sample yet"}
            </p>
          </div>
          <div className="capacity">
            <div>
              <code>
                {utilization === null ? "—" : utilization.toFixed(1) + "%"}
              </code>
              <span>
                Rated <code>{+rated.toFixed(3)} kW</code>
              </span>
            </div>
            <div className="scale" aria-hidden="true">
              <i style={{ width: Math.min(100, utilization ?? 0) + "%" }} />
            </div>
            <div aria-hidden="true">
              {[0, 25, 50, 75, 100].map((n) => (
                <code key={n}>{n}</code>
              ))}
            </div>
          </div>
        </section>
        <Metric
          label={building ? "Interval energy" : "Total energy"}
          value={
            building
              ? rows.length
                ? rows.reduce((v, r) => v + r.energy_kwh * 1000, 0).toFixed(3)
                : "—"
              : s.energy_kwh.toFixed(3)
          }
          unit={building ? "Wh" : "kWh"}
          note={building ? "Latest interval" : "Lifetime consumption"}
        />
        <Metric
          label="Devices"
          value={devices.length}
          note={
            rows.length +
            " sampled · " +
            rows.filter((r) => r.status === "Offline sensor").length +
            " offline"
          }
        />
        <Metric
          label="Active faults"
          value={faults ?? "—"}
          critical={!!faults}
          note={
            <button className="link" onClick={() => navigate(8)}>
              View detections <ArrowRight />
            </button>
          }
        />
      </div>
      <div className="analysis-grid">
        <TrendPanel
          key={building}
          data={data}
          building={building}
          history={history}
        />
        <CampusStrip
          data={data}
          building={building}
          incidents={error ? undefined : incidents}
          faultError={!!error}
          jump={jump}
        />
      </div>
      <div className="analysis-grid lower">
        <Campus
          items={data.campus.filter((c: Row) => !building || c.id === building)}
          running={running}
        />
        <Distribution data={data} rows={rows} />
        <section className="activity">
          <header>
            <h2>Maintenance activity</h2>
          </header>
          {error ? (
            <p role="alert">{error}</p>
          ) : incidents?.length ? (
            incidents.slice(0, 4).map((t) => (
              <div className="event" key={t.id}>
                <div>
                  <strong>{t.issue}</strong>
                  <p>
                    {t.name} · {t.room} · {ist(t.updated)} IST
                  </p>
                </div>
                <button
                  className="link"
                  onClick={() => navigate(9, t.device)}
                  aria-label={`Review tickets for ${t.name} in ${t.room}`}
                >
                  <Badge>{t.status}</Badge>
                  <ArrowRight />
                </button>
              </div>
            ))
          ) : (
            <p>{tickets ? "No recorded tickets." : "Loading tickets…"}</p>
          )}
          <button className="link" onClick={() => navigate(9)}>
            Open maintenance <ArrowRight />
          </button>
        </section>
      </div>
      <section>
        <header className="filter-bar">
          <h2>Latest readings</h2>
          <button className="link" onClick={() => navigate(3)}>
            Live monitoring <ArrowRight />
          </button>
        </header>
        <Readings data={data} rows={rows} limit={6} />
      </section>
    </>
  );
}
