import { useState, useEffect } from "react";
import { Evaluation } from "../components/Evaluation";
import { Scope } from "../components/Scope";
import { utc } from "../components/Data";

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
      <Scope
        source="Campus Sim"
        window="5 s horizon · Error over matched targets in the last 60 forecasts"
      />
      {items.length ? (
        items.map((p) => (
          <div key={p.id} className="projection">
            <div>
              <strong>{p.name}</strong>
              <p>Target {utc(p.target)} UTC</p>
            </div>
            <div>
              <b>{p.kw.toFixed(3)}</b> kW<p>Expected load</p>
            </div>
            <div>
              <b>{p.wh.toFixed(3)}</b> Wh<p>Five-second energy</p>
            </div>
            <div>
              <b>{p.mae?.toFixed(3) ?? "—"}</b> kW
              <p>MAE · {p.scored} matched</p>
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
        <Evaluation
          baseline="Previous reading"
          selected="Frozen XGBoost correction"
          scores={{
            "Previous reading": t.baseline,
            "Frozen XGBoost correction": t.correction,
          }}
          window="UCI 235 · Full external evaluation"
        />
        <p>
          Whole-house and appliance targets differ. Compare each model against
          persistence on the same dataset.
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
          <table className="metrics">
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
