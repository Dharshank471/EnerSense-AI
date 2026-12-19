import { useState, useEffect } from "react";
import Trend from "../charts/Trend";
import { Badge } from "../components/Data";
import { ist } from "../services/time";
import { Scope } from "../components/Scope";

import { Play, RefreshCw } from "lucide-react";
import { api } from "../services/api";

type Split = {
  rows: number;
  start: string;
  end: string;
  mae_Wh?: Record<string, number>;
};
type Snapshot = {
  issue?: string;
  raw: null | {
    rows: number;
    columns: number;
    missing: number;
    duplicates: number;
    gaps: number;
    daily: { date: string; kWh: number; samples: number }[];
    preview: Record<string, string | number>[];
  };
  report: null | {
    run_id: number;
    warmup: number;
    step_minutes: number;
    splits: Record<string, Split>;
  };
  runs: {
    id: number;
    status: string;
    started: string;
    finished: string | null;
  }[];
};
const colors = ["var(--actual)", "var(--predicted)", "var(--secondary)"];
const count = (v: number) => v.toLocaleString("en-US");
export default function Engineering({ admin }: { admin: boolean }) {
  const [data, setData] = useState<Snapshot>(),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [month, setMonth] = useState("");
  async function load(run = false) {
    setBusy(run ? "Running" : "Loading");
    setError("");
    setMessage("");
    try {
      if (run) {
        try {
          const job = await api("engineering/run", "POST");
          setMessage("Run #" + job.run_id + " completed.");
        } catch (e) {
          setError((e as Error).message);
        }
      }
      setData(await api("engineering"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const raw = data?.raw,
    report = data?.report;
  const splits = Object.entries(report?.splits ?? {});
  const total = splits.reduce((a, [, s]) => a + s.rows, 0);
  const scores = report?.splits.validation.mae_Wh;
  return (
    <div className="engineering">
      <section>
        <header>
          <div>
            <h2>Appliances Energy Prediction</h2>
            <a
              href="https://archive.ics.uci.edu/dataset/374/appliances+energy+prediction"
              target="_blank"
              rel="noreferrer"
            >
              UCI Machine Learning Repository ↗
            </a>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => load()}
            >
              <RefreshCw size={16} />
              Refresh
            </button>
            {admin && (
              <button disabled={!!busy || !raw} onClick={() => load(true)}>
                <Play size={15} />
                {busy === "Running" ? "Running…" : "Run Pipeline"}
              </button>
            )}
          </div>
        </header>
        <p>
          Residential measurements at 10-minute intervals. The building
          simulator uses a separate dataset.
        </p>
        <ol className="pipeline">
          {[
            "Verify source",
            "Validate intervals",
            "Build features",
            "Split by time",
          ].map((stage, i) => (
            <li key={stage}>
              <span>0{i + 1}</span>
              {stage}
            </li>
          ))}
        </ol>
        {!admin && <p>Only administrators can run the pipeline.</p>}
        {busy && (
          <p role="status">
            {busy === "Running"
              ? "Validating, creating features and saving chronological splits…"
              : "Loading source and run history…"}
          </p>
        )}
        {message && (
          <div role="status" className="good">
            {message}
          </div>
        )}
        {(error || data?.issue) && (
          <div role="alert" className="bad">
            {error || data?.issue}
          </div>
        )}
      </section>
      {raw && (
        <>
          <div className="cards">
            {[
              ["Source rows", raw.rows],
              ["Missing values", raw.missing],
              ["Duplicate rows", raw.duplicates],
              ["Interval gaps", raw.gaps],
            ].map(([key, n]) => (
              <section key={key}>
                <p>{key}</p>
                <b>{count(Number(n))}</b>
              </section>
            ))}
          </div>
          <section>
            <header>
              <div>
                <h2>Daily appliance energy</h2>
                <p>
                  kWh per source day · First and last dates cover partial days
                </p>
              </div>
              <select
                aria-label="Filter by month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                <option value="">All months</option>
                {Array.from(
                  new Set(raw.daily.map((d) => d.date.slice(0, 7))),
                ).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </header>
            <Trend
              source="UCI Research"
              window={
                "UCI 374 · Daily totals · " + (month || "All available dates")
              }
              data={raw.daily.filter((d) => d.date.startsWith(month))}
              actual="kWh"
              name="Appliance energy"
              unit="kWh"
              axis="date"
              tick={(v) => v.slice(5)}
            />
          </section>
        </>
      )}
      <section>
        <h2>Preprocessing results</h2>
        {!report ? (
          <p>
            {data
              ? "No completed report available. Run the pipeline to create one."
              : "Loading…"}
          </p>
        ) : (
          <>
            <Scope
              source="UCI Research"
              window="UCI 374 · All chronological splits after warm-up · IST replay"
            />
            <p>
              Run #{report.run_id} · {count(total)} examples after{" "}
              {report.warmup} warm-up rows · {report.step_minutes}-minute
              forecast
            </p>
            <p>
              Replay treats unzoned source times as UTC and displays them in
              IST.
            </p>
            <div
              className="flex overflow-hidden h-3"
              aria-label="Chronological dataset distribution"
            >
              {splits.map(([name, s], i) => (
                <div
                  key={name}
                  style={{
                    background: colors[i],
                    width: (s.rows / total) * 100 + "%",
                  }}
                />
              ))}
            </div>
            <div className="scroll">
              <table className="splits">
                <thead>
                  <tr>
                    <th>Split</th>
                    <th>Rows</th>
                    <th>Share</th>
                    <th>Start (IST)</th>
                    <th>End (IST)</th>
                  </tr>
                </thead>
                <tbody>
                  {splits.map(([name, s], i) => (
                    <tr key={name}>
                      <td style={{ color: colors[i] }} className="capitalize">
                        ● {name}
                      </td>
                      <td>{count(s.rows)}</td>
                      <td>{((100 * s.rows) / total).toFixed(1)}%</td>
                      <td>{ist(s.start)}</td>
                      <td>{ist(s.end)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {scores && (
              <p className="mt-4">
                Validation mean absolute error · Previous interval{" "}
                <strong>{scores.Appliances_lag1.toFixed(2)} Wh</strong> · Same
                time yesterday <strong>{scores.Wh_lag144.toFixed(2)} Wh</strong>
              </p>
            )}
          </>
        )}
      </section>
      {raw && (
        <section>
          <h2>Raw dataset preview</h2>
          <p>
            Source timestamps as recorded · First {raw.preview.length} rows ·{" "}
            {raw.columns} columns · Appliances and lights in Wh, temperatures in
            °C and humidity in %
          </p>
          <div className="scroll">
            <table className="metrics">
              <thead>
                <tr>
                  {Object.keys(raw.preview[0]).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {raw.preview.map((r, i) => (
                  <tr key={i}>
                    {Object.entries(r).map(([k, v]) => (
                      <td key={k}>
                        {typeof v === "number"
                          ? +v.toFixed(3)
                          : v.replace("T", " ").slice(0, 19)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section>
        <h2>Pipeline history</h2>
        <p>Latest first · IST</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Run</th>
                <th>Status</th>
                <th>Started</th>
                <th>Finished</th>
              </tr>
            </thead>
            <tbody>
              {data?.runs.map((r) => (
                <tr key={r.id}>
                  <td>#{r.id}</td>
                  <td
                    className={
                      r.status === "completed"
                        ? "good"
                        : r.status === "failed"
                          ? "bad"
                          : ""
                    }
                  >
                    <Badge
                      tone={
                        r.status === "completed"
                          ? "good"
                          : r.status === "failed"
                            ? "bad"
                            : "neutral"
                      }
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td>{ist(r.started)}</td>
                  <td>{r.finished ? ist(r.finished) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && !data.runs.length && <p>No recorded runs.</p>}
        </div>
      </section>
    </div>
  );
}
