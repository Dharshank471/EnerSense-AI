import { useState, useEffect, useRef } from "react";
import { FileUp, ArrowRight, Download } from "lucide-react";
import {
  reasons,
  TARGET,
  type Inspection,
  type Reason,
  type Summary,
} from "../services/meter";
import { Scope } from "../components/Scope";
import { utc } from "../components/Data";
import Trend from "../charts/Trend";

type Analysis = {
  samples: number;
  interval: number;
  peak: number;
  energy: number;
  start: string;
  end: string;
  preview: { timestamp: string; kw: number }[];
};
function bytes(n: number) {
  return n < 1000 ? n + " B" : (n / 1000).toFixed(1) + " KB";
}
function reason(code: string) {
  return Object.hasOwn(reasons, code) ? (
    <>
      <code>{code}</code> {reasons[code as Reason]}
    </>
  ) : (
    code
  );
}
function PowerProfile({
  profile,
}: {
  profile: NonNullable<Summary["profile"]>;
}) {
  const { peak, ranges, start, end } = profile;
  const y = (v: number) => 46 - (42 * v) / (peak || 1);
  const x = (i: number) => 2 + (596 * i) / (ranges.length - 1);
  return (
    <figure className="meter-trace">
      <figcaption>
        <Scope
          source="Meter CSV"
          window="Local preview · Entire selection · Min–max power (kW)"
        />
        <span>
          Peak <code>{peak.toFixed(3)} kW</code>
        </span>
      </figcaption>
      <svg
        viewBox="0 0 600 50"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Power ranges across ${ranges.length} groups from ${utc(start)} to ${utc(end)} UTC. Peak ${peak.toFixed(3)} kW.`}
      >
        <path
          d="M0 4H600 M0 25H600 M0 46H600"
          stroke="var(--grid)"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          fill="none"
          stroke="var(--actual)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          points={ranges.map(([, max], i) => x(i) + "," + y(max)).join(" ")}
        />
        {ranges.map(([min, max], i) => (
          <line
            key={i}
            x1={x(i)}
            x2={x(i)}
            y1={y(min)}
            y2={y(max)}
            vectorEffect="non-scaling-stroke"
            stroke="var(--actual)"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ))}
      </svg>
      <div>
        <time>{utc(start)} UTC</time>
        <time>{utc(end)} UTC</time>
      </div>
    </figure>
  );
}

function downloadCopy(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function Meter() {
  const [source, setSource] = useState<File>(),
    [inspection, setInspection] = useState<Inspection>(),
    [reduced, reduce] = useState(false),
    [result, setResult] = useState<Analysis>(),
    [error, fail] = useState(""),
    [dragging, drag] = useState(false),
    [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function reset(file?: File) {
    if (busy) return;
    setSource(file);
    setInspection(undefined);
    setResult(undefined);
    fail("");
    reduce(false);
    if (!file && picker.current) picker.current.value = "";
  }
  useEffect(() => {
    if (!source) return;
    const worker = new Worker(
      new URL("../services/meter.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({ data }) => {
      if (data.error) fail(data.error);
      else {
        setInspection(data.inspection);
        reduce(!!data.inspection.trimmed);
      }
      worker.terminate();
    };
    worker.onerror = () => {
      fail("Could not inspect this file. Choose a smaller UTF-8 CSV.");
      worker.terminate();
    };
    worker.postMessage(source);
    return () => worker.terminate();
  }, [source]);
  const selected = reduced ? inspection?.trimmed : inspection?.original;
  const file = reduced ? inspection?.trimmed?.file : source;
  async function upload() {
    if (!file || !selected || selected.issues.length || busy) return;
    setBusy(true);
    setResult(undefined);
    fail("");
    try {
      const form = new FormData();
      form.append("file", file);
      const r = await fetch("/api/v1/meters/analyze", {
        method: "POST",
        headers: { Authorization: "Bearer " + sessionStorage.token },
        body: form,
      });
      if (r.status === 413) throw Error("file_too_large");
      const body = await r.json();
      if (!r.ok)
        throw Error(body.detail || "Check the file and try uploading again.");
      setResult(body);
    } catch (e) {
      fail(
        e instanceof TypeError
          ? "Upload interrupted. Check the connection and try again."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  const copy = inspection?.trimmed;
  return (
    <>
      <section className="meter-import">
        <div
          className={"file-zone" + (dragging ? " dragging" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            if (!busy) drag(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              drag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            drag(false);
            if (busy) return;
            if (e.dataTransfer.files.length !== 1) {
              reset();
              fail("Drop one meter CSV at a time.");
              return;
            }
            reset(e.dataTransfer.files[0]);
          }}
        >
          <Scope
            source="Meter CSV"
            window="Inspect locally · Upload only after review"
          />
          <h2>Measure peak demand and energy use</h2>
          <p>
            Drop a meter export here to find peak power (kW) and total energy
            (kWh). Analysis stays separate from campus readings, model training
            and reports.
          </p>
          <label className="file-pick">
            <FileUp />
            Choose CSV
            <input
              ref={picker}
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              aria-label="Meter CSV"
              onChange={(e) => {
                reset(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {source && (
            <p className="file-info">
              {source.name} · {bytes(source.size)}{" "}
              <button className="link" disabled={busy} onClick={() => reset()}>
                Remove
              </button>
            </p>
          )}
          {source && !inspection && !error && (
            <p role="status">Inspecting locally…</p>
          )}
          {error && <p role="alert">{reason(error)}</p>}
        </div>
        <div className="spec">
          <h3>Example · UTF-8 CSV</h3>
          <pre className="scroll">
            {
              "timestamp,power_kw\n2026-01-01T00:00:00Z,1.20\n2026-01-01T00:05:00Z,1.35"
            }
          </pre>
          <p>
            Use Z or a UTC offset and regular intervals up to one day. A column
            named power is read as kW. Above {bytes(TARGET)}, the browser
            prepares a smaller copy in memory. Upload limit 2 MB.
          </p>
        </div>
      </section>
      {inspection && source && selected && (
        <section className="upload-review">
          <header>
            <h2>Upload review</h2>
            <div className="segments">
              {[false, true].map((v) => (
                <button
                  key={String(v)}
                  disabled={busy || (v && !copy)}
                  aria-pressed={v === reduced}
                  onClick={() => {
                    reduce(v);
                    setResult(undefined);
                    fail("");
                  }}
                >
                  {v ? "Trimmed copy" : "Original"}
                </button>
              ))}
            </div>
          </header>
          <div className="projection" aria-live="polite">
            <div>
              <b>
                {bytes(source.size)}
                {copy && " → " + bytes(copy.file.size)}
              </b>
              <p>
                File size{" "}
                {copy &&
                  (copy.file.size < source.size
                    ? "· " +
                      ((1 - copy.file.size / source.size) * 100).toFixed(1) +
                      "% smaller"
                    : "· Normalized")}
              </p>
            </div>
            <div>
              <b>
                {inspection.original.rows.toLocaleString()}
                {copy && " → " + copy.rows.toLocaleString()}
              </b>
              <p>Rows</p>
            </div>
            <div>
              <b>
                {copy && (
                  <>
                    {inspection.original.interval
                      ? inspection.original.interval + " s"
                      : inspection.combined
                        ? "Grouped"
                        : "Irregular"}{" "}
                    →{" "}
                  </>
                )}
                {(copy ?? selected).interval
                  ? (copy ?? selected).interval + " s"
                  : "Irregular"}
              </b>
              <p>Interval {copy && "· Original → copy"}</p>
            </div>
            <div>
              <b>
                {selected.energy === null
                  ? "—"
                  : selected.energy.toFixed(4) + " kWh"}
              </b>
              <p>Energy · {reduced ? "Trimmed copy" : "Original"}</p>
            </div>
          </div>
          {selected.profile && !result && (
            <PowerProfile profile={selected.profile} />
          )}
          {copy && (
            <>
              <p>
                Full trimmed series · UTC and kW only. Original file unchanged.{" "}
                {inspection.dropped > 0 &&
                  `Dropped ${inspection.dropped} invalid rows. `}
                {inspection.duplicates > 0 &&
                  `Kept the last value for ${inspection.duplicates} duplicates. `}
                {inspection.combined > 0 &&
                  `Combined ${inspection.combined} simultaneous readings from distinct devices.`}
              </p>
              {copy.resampled && (
                <p>
                  Regularized using time-weighted averages. Each value holds
                  until the next reading, including across gaps. Peaks may be
                  lower.{" "}
                  {copy.tail > 0 && "Excluded " + copy.tail + " s at the end."}
                </p>
              )}
            </>
          )}
          {reduced && inspection.original.issues.length > 0 && (
            <details>
              <summary>
                Original file checks ({inspection.original.issues.length})
              </summary>
              {inspection.original.issues.map((k) => (
                <p key={k}>{reason(k)}</p>
              ))}
            </details>
          )}
          {selected.issues.map((k) => (
            <p key={k} role="alert">
              {reason(k)}
            </p>
          ))}
          <div className="control-group">
            <button
              onClick={upload}
              disabled={!!selected.issues.length || busy}
            >
              {busy
                ? "Analyzing…"
                : reduced
                  ? "Upload trimmed copy"
                  : "Upload original"}
              <ArrowRight />
            </button>
            {copy && reduced && (
              <button
                className="secondary"
                onClick={() => downloadCopy(copy.file)}
              >
                <Download /> Save trimmed CSV
              </button>
            )}
          </div>
        </section>
      )}
      {result && (
        <section>
          <h2>
            {result.samples.toLocaleString()} observations · {result.interval} s
            apart
          </h2>
          <p>
            {utc(result.start)} to {utc(result.end)} UTC
          </p>
          <div className="projection">
            <div>
              <b>{result.peak.toFixed(3)} kW</b>
              <p>Peak · Entire upload</p>
            </div>
            <div>
              <b>{result.energy.toFixed(4)} kWh</b>
              <p>Integrated energy · Entire upload</p>
            </div>
          </div>
          <Trend
            source="Meter CSV"
            window={
              "Last " +
              result.preview.length +
              " of " +
              result.samples +
              " uploaded samples · UTC"
            }
            data={result.preview}
            actual="kw"
            name="Meter power"
            unit="kW"
            axis="timestamp"
            tick={(v) => v.slice(11, 19)}
            label={(v) => utc(v) + " UTC"}
          />
        </section>
      )}
    </>
  );
}
