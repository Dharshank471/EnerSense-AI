import { useState, useEffect } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity } from "lucide-react";
import { api } from "../services/api";

type Projection = {
  id: number;
  name: string;
  target: string;
  kw: number;
  wh: number;
  mae: number | null;
  scored: number;
};
export function Campus({
  items,
  running,
}: {
  items: Projection[];
  running: boolean;
}) {
  return (
    <section className="campus">
      <header>
        <h2>
          <Activity />
          Campus forecast
        </h2>
        <small>{running ? "NEXT 5 SECONDS" : "LAST SAVED ESTIMATE"}</small>
      </header>
      {items.length ? (
        items.map((p) => (
          <div key={p.id} className="projection">
            <div>
              <strong>{p.name}</strong>
              <p>Target {new Date(p.target).toLocaleString()}</p>
            </div>
            <div>
              <b>{p.kw.toFixed(3)}</b> kW<p>Expected load</p>
            </div>
            <div>
              <b>{p.wh.toFixed(3)}</b> Wh<p>Five-second energy</p>
            </div>
            <div>
              <b>{p.mae?.toFixed(3) ?? "—"}</b> kW
              <p>Mean error · {p.scored} matched</p>
            </div>
          </div>
        ))
      ) : (
        <p>Start the simulator to generate a forecast for each building.</p>
      )}
      <p>
        Exponential smoothing uses simulated campus power. Errors compare recent
        forecasts with the next measured load.
      </p>
    </section>
  );
}

type Score = { mae: number; rmse: number; r2: number };
type Check = {
  transfer: {
    baseline: Score;
    correction: Score;
    used: number;
    start: string;
    end: string;
  };
  stress: {
    accuracy: number;
    macro_f1: number;
    rows: number;
    false_positive_rate: number;
    classes: Record<string, number | Record<string, number>>;
  };
};
export function Validation() {
  const [check, set] = useState<Check>(),
    [error, fail] = useState("");
  useEffect(() => {
    api("ml/validation")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  if (!check) return <section>{error || "Loading experiments…"}</section>;
  const { transfer: t, stress: s } = check;
  return (
    <>
      <section>
        <small>EXTERNAL HOUSEHOLD · UCI 235</small>
        <h2>How well does the forecast transfer?</h2>
        <p>
          {t.used.toLocaleString("en-US")} complete examples ·{" "}
          {t.start.slice(0, 10)} to {t.end.slice(0, 10)}
        </p>
        <p>
          Whole-house electricity from a different home. Lighting was
          unavailable and left missing. The appliance model was evaluated
          without fitting to this home.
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
              {[t.baseline, t.correction].map((v, i) => (
                <tr key={i}>
                  <td>{i ? "XGBoost correction" : "Previous reading"}</td>
                  <td>{v.mae.toFixed(2)}</td>
                  <td>{v.rmse.toFixed(2)}</td>
                  <td>{v.r2.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4">
          <strong>
            {t.baseline.mae < t.correction.mae
              ? "Previous reading"
              : "XGBoost correction"}
          </strong>{" "}
          has the lower error here. Different targets limit comparison with UCI
          374.
        </p>
      </section>
      <section>
        <small>SIMULATED FAULT STRESS TEST</small>
        <h2>Noise and weaker fault signatures</h2>
        <p>
          {s.rows.toLocaleString()} synthetic cases with altered voltage,
          temperature, load and telemetry indicators.
        </p>
        <div className="projection">
          <div>
            <b>{(s.accuracy * 100).toFixed(2)}%</b>
            <p>Accuracy</p>
          </div>
          <div>
            <b>{s.macro_f1.toFixed(3)}</b>
            <p>Macro F1</p>
          </div>
          <div>
            <b>{(s.false_positive_rate * 100).toFixed(2)}%</b>
            <p>False positive rate</p>
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Scenario</th>
                <th>Precision</th>
                <th>Recall</th>
                <th>F1</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(s.classes).map(([name, m]) =>
                typeof m === "number" ? null : (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{m.precision.toFixed(3)}</td>
                    <td>{m.recall.toFixed(3)}</td>
                    <td>{m["f1-score"].toFixed(3)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
        <p>
          These are controlled perturbations. Physical sensor accuracy remains
          unknown.
        </p>
      </section>
    </>
  );
}

type Analysis = {
  samples: number;
  interval: number;
  peak: number;
  energy: number;
  start: string;
  end: string;
  preview: { timestamp: string; kw: number }[];
};
export function Meter() {
  const [result, set] = useState<Analysis>(),
    [error, fail] = useState(""),
    [busy, working] = useState(false);
  async function analyze(file: File) {
    working(true);
    set(undefined);
    fail("");
    try {
      if (file.size > 2000000) throw Error("File exceeds 2 MB.");
      const form = new FormData();
      form.append("file", file);
      const r = await fetch("/api/v1/meters/analyze", {
        method: "POST",
        headers: { Authorization: "Bearer " + sessionStorage.token },
        body: form,
      });
      const body = await r.json();
      if (!r.ok) throw Error(body.detail);
      set(body);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working(false);
    }
  }
  return (
    <>
      <section>
        <h2>Analyze a meter export</h2>
        <p>
          Choose a UTF-8 CSV under 2 MB. Use regular intervals and include a
          time zone. The server analyzes the file without adding it to the
          simulator or training data.
        </p>
        <pre className="scroll mb-5">
          {
            "timestamp,power_kw\n2026-01-01T00:00:00Z,1.20\n2026-01-01T00:05:00Z,1.35"
          }
        </pre>
        <input
          aria-label="Meter CSV"
          type="file"
          accept=".csv"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) analyze(f);
          }}
        />
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
      </section>
      {result && (
        <section>
          <h2>
            {result.samples.toLocaleString()} observations · {result.interval}{" "}
            seconds apart
          </h2>
          <p>
            {result.start} to {result.end}
          </p>
          <div className="projection">
            <div>
              <b>{result.peak.toFixed(3)}</b> kW<p>Peak</p>
            </div>
            <div>
              <b>{result.energy.toFixed(4)}</b> kWh<p>Integrated energy</p>
            </div>
          </div>
          <p>
            Power is held constant until the next timestamp. The chart shows up
            to 144 latest samples.
          </p>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={result.preview}>
              <XAxis
                dataKey="timestamp"
                tickFormatter={(v) => v.slice(11, 19)}
              />
              <YAxis />
              <Tooltip contentStyle={{ background: "#101f38" }} />
              <Line dataKey="kw" name="kW" stroke="#27d6ef" />
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}
    </>
  );
}
