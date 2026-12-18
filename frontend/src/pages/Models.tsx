import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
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
        <header>
          <div>
            <small>10-MINUTE FORECAST · UCI APPLIANCES</small>
            <h1>{d.next_wh[model].toFixed(1)} Wh</h1>
            <p>Next interval after the historical series · {d.next_time}</p>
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
          Final 24 hours of test data · Each forecast uses the previous observed
          intervals.
        </p>
        <ResponsiveContainer width="100%" height={295}>
          <LineChart data={d.replay}>
            <CartesianGrid vertical={false} stroke="#283950" />
            <XAxis
              minTickGap={30}
              dataKey="date"
              tickFormatter={(v) => v.slice(11, 16)}
            />
            <YAxis width={55} unit=" Wh" />
            <Tooltip
              labelFormatter={(v) => String(v).replace("T", " ").slice(0, 16)}
              contentStyle={{ background: "#0d182a" }}
            />
            <Legend />
            <Line
              dataKey="actual"
              name="Observed"
              stroke="#2ddcf9"
              dot={false}
              strokeWidth={2}
              isAnimationActive={false}
            />
            <Line
              dataKey={model}
              stroke="#ffb758"
              dot={false}
              strokeWidth={2}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </section>
      <section>
        <header>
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
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>MAE (Wh)</th>
                <th>RMSE (Wh)</th>
                <th>R²</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(d[split]).map(([key, s]) => (
                <tr key={key}>
                  <td>{key}</td>
                  <td>{s.mae.toFixed(2)}</td>
                  <td>{s.rmse.toFixed(2)}</td>
                  <td>{s.r2.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
export function Detections({ tick }: { tick?: string }) {
  const { data: d, error } = useReport<DetectorData>("ml/detections", tick);
  const [only, filter] = useState(false);
  if (error || !d)
    return <section>{error || "Checking measurements…"}</section>;
  const faults = d.rows.filter((r) => r.label !== "Normal");
  const rows = only ? faults : d.rows;
  return (
    <>
      <section>
        <header>
          <div>
            <small>SIMULATED DEVICE DIAGNOSTICS</small>
            <h1 className={faults.length ? "bad" : ""}>
              {faults.length} flagged / {d.rows.length} devices
            </h1>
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
        {!rows.length ? (
          <p>
            {d.rows.length
              ? "No devices flagged."
              : "Start the simulator and wait for the first sample."}
          </p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Device",
                    "Room",
                    "Classification",
                    "Power (kW)",
                    "V",
                    "°C",
                    "Sample time",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      #{r.id} {r.name}
                    </td>
                    <td>{r.room}</td>
                    <td className={r.label === "Normal" ? "good" : "bad"}>
                      {r.label}
                    </td>
                    <td>{r.power_kw.toFixed(3)}</td>
                    <td>{r.voltage.toFixed(1)}</td>
                    <td>{r.temperature.toFixed(1)}</td>
                    <td>{new Date(r.timestamp).toLocaleString()}</td>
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
          <table>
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
