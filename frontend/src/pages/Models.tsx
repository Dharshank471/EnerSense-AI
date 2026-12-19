import { useEffect, useState } from "react";
import Trend from "../charts/Trend";
import { Badge, locationOf, type Row } from "../components/Data";
import { ist } from "../services/time";

import { Evaluation } from "../components/Evaluation";
import { moveRow, TriageHelp } from "../components/Triage";
import { api } from "../services/api";

function useReport<T>(path: string, tick?: string) {
  const [data, set] = useState<T>(),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    api(path)
      .then((v) => {
        if (active) {
          set(v);
          fail("");
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [path, tick]);
  return { data, error };
}
type Scores = { mae: number; rmse: number; r2: number };
type ForecastData = {
  selected: string;
  next_time: string;
  next_wh: Record<string, number>;
  validation: Record<string, Scores>;
  test: Record<string, Scores>;
  replay: Record<string, string | number>[];
  train_rows: number;
  test_rows: number;
  validation_rows: number;
};
export function Forecast() {
  const { data: d, error } = useReport<ForecastData>("ml/forecast");
  const [choice, choose] = useState(""),
    [split, change] = useState<"validation" | "test">("test");
  if (error || !d) return <section>{error || "Loading forecasts…"}</section>;
  const model = choice || d.selected;
  return (
    <>
      <section>
        <header className="filter-bar">
          <div>
            <small>10-MINUTE FORECAST · UCI APPLIANCES</small>
            <h2 className="forecast-value">{d.next_wh[model].toFixed(1)} Wh</h2>
            <p>
              Next interval after the historical series · {ist(d.next_time)} IST
            </p>
          </div>
          <select
            aria-label="Forecast model"
            value={model}
            onChange={(e) => choose(e.target.value)}
          >
            {Object.keys(d.next_wh).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </header>
        <p>
          Selected by lowest validation MAE · <strong>{d.selected}</strong>. The
          residential forecast uses the last observed UCI measurements.
        </p>
      </section>
      <section>
        <h2>Actual vs predicted energy</h2>
        <p>
          Each forecast uses earlier observations. Replay treats unzoned source
          times as UTC and displays them in IST. The split selector changes only
          the score table.
        </p>
        <Trend
          source="UCI Research"
          window="UCI 374 · Last 24 test hours · 10 min intervals · IST"
          data={d.replay}
          axis="date"
          actual="actual"
          name="Observed"
          prediction={model}
          unit="Wh"
          tick={(v) => ist(v).slice(11, 16)}
          label={(v) => ist(v).slice(0, 16) + " IST"}
          height={275}
        />
      </section>
      <section>
        <header className="filter-bar">
          <h2>Model comparison</h2>
          <select
            aria-label="Evaluation split"
            value={split}
            onChange={(e) =>
              change(e.target.value === "validation" ? "validation" : "test")
            }
          >
            <option value="test">Test</option>
            <option value="validation">Validation</option>
          </select>
        </header>
        <p>
          {d.train_rows.toLocaleString()} training rows ·{" "}
          {d.validation_rows.toLocaleString()} validation rows ·{" "}
          {d.test_rows.toLocaleString()} test rows
        </p>
        <Evaluation
          scores={d[split]}
          baseline="Previous interval"
          selected={model}
          onSelect={choose}
          window={
            "UCI 374 · " + (split === "test" ? "Test" : "Validation") + " split"
          }
        />
        <p>
          Lower errors are better. A negative R² means higher squared error than
          predicting the evaluation period’s mean.
        </p>
      </section>
    </>
  );
}
type DetectorData = {
  rows: {
    id: number;
    name: string;
    room: string;
    floor: string;
    label: string;
    power_kw: number;
    voltage: number;
    temperature: number;
    timestamp: string;
  }[];
  train_rows: number;
  test_rows: number;
  metrics: Record<string, number | Record<string, number>>;
};
export function Detections({
  tick,
  data,
  review,
}: {
  tick?: string;
  data: Row;
  review: (id: number) => void;
}) {
  const { data: d, error } = useReport<DetectorData>("ml/detections", tick);
  const [only, filter] = useState(false);
  if (error || !d)
    return <section>{error || "Checking measurements…"}</section>;
  const faults = d.rows.filter((r) => r.label !== "Normal");
  const rows = only ? faults : d.rows;
  return (
    <>
      <section>
        <header className="filter-bar">
          <div>
            <small>SIMULATED DEVICE DIAGNOSTICS</small>
            <h2 className={faults.length ? "bad" : ""}>
              {faults.length} flagged / {d.rows.length} devices
            </h2>
          </div>
          <button className="secondary" onClick={() => filter(!only)}>
            {only ? "Show all devices" : "Show flagged only"}
          </button>
        </header>
        <p>
          Latest stored sample per device. The decision tree checks voltage,
          rated load, temperature, repeated readings and operating schedules.
          Simulator labels are excluded.
        </p>
        <TriageHelp />
        {!rows.length ? (
          <p>
            {d.rows.length
              ? "No devices flagged."
              : "Start the simulator and wait for the first sample."}
          </p>
        ) : (
          <div className="scroll">
            <table className="signals">
              <thead>
                <tr>
                  {[
                    "Device",
                    "Location",
                    "Classification",
                    "Power (kW)",
                    "V",
                    "°C",
                    "Sample (IST)",
                    "Review",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody onKeyDown={moveRow}>
                {rows.map((r, i) => (
                  <tr key={r.id} tabIndex={i === 0 ? 0 : -1}>
                    <td>
                      #{r.id} {r.name}
                    </td>
                    <td>
                      {locationOf(data, r.id).building?.name}
                      <br />
                      {r.floor} · {r.room}
                    </td>
                    <td className={r.label === "Normal" ? "good" : "bad"}>
                      <Badge>{r.label}</Badge>
                    </td>
                    <td>{r.power_kw.toFixed(3)}</td>
                    <td>{r.voltage.toFixed(1)}</td>
                    <td>{r.temperature.toFixed(1)}</td>
                    <td>{ist(r.timestamp)}</td>
                    <td>
                      {r.label === "Normal" ? (
                        "—"
                      ) : (
                        <button className="link" onClick={() => review(r.id)}>
                          Review tickets
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section>
        <h2>Synthetic evaluation</h2>
        <p>
          {d.train_rows.toLocaleString()} training examples ·{" "}
          {d.test_rows.toLocaleString()} test examples ·{" "}
          {(Number(d.metrics.accuracy) * 100).toFixed(1)}% accuracy
        </p>
        <p>
          Both periods use the same simulator rules. Performance on physical
          equipment is unknown. Nighttime usage requires an observable
          off-schedule load and stuck readings require a preceding sample.
        </p>
        <div className="scroll">
          <table className="metrics">
            <thead>
              <tr>
                <th>Class</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1</th>
                <th>Samples</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(d.metrics).map(([name, m]) =>
                typeof m === "number" ? null : (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{m.precision.toFixed(3)}</td>
                    <td>{m.recall.toFixed(3)}</td>
                    <td>{m["f1-score"].toFixed(3)}</td>
                    <td>{m.support}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
