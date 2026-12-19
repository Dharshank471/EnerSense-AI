import { ExportScope } from "../components/Scope";
import { moveRow, TriageHelp } from "../components/Triage";
import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw, X } from "lucide-react";
import { api } from "../services/api";
import { Badge, locationOf, type Row } from "../components/Data";
import { ist } from "../services/time";
export type Ticket = {
  id: number;
  alert: number;
  device: number;
  room: string;
  name: string;
  issue: string;
  active: boolean;
  owner: string | null;
  status: string;
  created: string;
  updated: string;
};

export function ClearanceRail({ ticket: t }: { ticket: Ticket }) {
  const stages: [string, boolean][] = [
    ["Detected", true],
    ["Claimed", t.owner !== null],
    ["Cleared", !t.active],
    ["Resolved", t.status === "Resolved"],
  ];
  return (
    <ol className="clearance" aria-label="Ticket progress">
      {stages.map(([name, done]) => (
        <li
          key={name}
          data-done={done}
          className={name === "Detected" && t.active ? "bad" : ""}
        >
          {name}
          <span className="sr-only">{done ? " complete" : " pending"}</span>
        </li>
      ))}
    </ol>
  );
}
export function ReportButtons() {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  function download(kind: string) {
    setBusy(true);
    fail("");
    (async () => {
      const r = await fetch("/api/v1/reports/" + kind, {
        headers: { Authorization: "Bearer " + sessionStorage.token },
      });
      if (!r.ok)
        throw Error(
          "Unable to download report. Check your session and server.",
        );
      const url = URL.createObjectURL(await r.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "EnerSense-report." + kind;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    })()
      .catch((e) => fail(e.message))
      .finally(() => setBusy(false));
  }
  return (
    <>
      <div className="flex gap-3 flex-wrap">
        <button disabled={busy} onClick={() => download("pdf")}>
          <FileText size={18} />
          Download PDF
        </button>
        <button disabled={busy} onClick={() => download("xlsx")}>
          <FileSpreadsheet size={18} />
          Download Excel
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export default function Maintenance({
  tick,
  data,
  deviceId,
  clearDevice,
}: {
  tick?: string;
  data: Row;
  deviceId?: number;
  clearDevice: () => void;
}) {
  const [rows, set] = useState<Ticket[]>(),
    [filter, show] = useState("All"),
    [error, fail] = useState(""),
    [loadError, loadFailed] = useState(""),
    [busy, working] = useState(false),
    [revision, refresh] = useState(0);
  const role = sessionStorage.role;
  useEffect(() => {
    let valid = true;
    api("maintenance")
      .then((items) => {
        if (valid) {
          set(items);
          loadFailed("");
        }
      })
      .catch((e) => {
        if (valid) loadFailed(e.message);
      });
    return () => {
      valid = false;
    };
  }, [tick, revision]);
  async function perform(task: () => Promise<void>) {
    working(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working(false);
      refresh((v) => v + 1);
    }
  }
  const scoped = (rows ?? []).filter((r) => !deviceId || r.device === deviceId);
  const matching = (key: string) =>
    scoped.filter(
      (r) =>
        key === "All" ||
        (key === "Active signals" ? r.active : r.status === key),
    );
  const visible = matching(filter);
  const filters = [
    "All",
    "Active signals",
    "Open",
    "In progress",
    "Resolved",
  ].map((key) => ({
    key,
    count: matching(key).length,
  }));
  return (
    <>
      <section>
        <header className="filter-bar ticket-filter">
          <h2>Maintenance tickets</h2>
          {deviceId && (
            <button className="link" onClick={clearDevice}>
              Device <code>#{deviceId}</code> · Show all devices <X />
            </button>
          )}
          <div className="control-group">
            <div role="group" aria-label="Ticket filter" className="queue">
              {filters.map(({ key: k, count }) => {
                return (
                  <button
                    key={k}
                    className="plain"
                    aria-pressed={k === filter}
                    onClick={() => show(k)}
                  >
                    {k}{" "}
                    <code
                      className={k === "Active signals" && count ? "bad" : ""}
                    >
                      {rows ? count : "—"}
                    </code>
                  </button>
                );
              })}
            </div>
            <select
              className="queue-select"
              aria-label="Ticket filter"
              value={filter}
              onChange={(e) => show(e.target.value)}
            >
              {filters.map(({ key, count }) => (
                <option key={key} value={key}>
                  {key} · {rows ? count : "—"}
                </option>
              ))}
            </select>
            <button
              className="secondary icon"
              aria-label="Refresh tickets"
              onClick={() => refresh((v) => v + 1)}
            >
              <RefreshCw size={16} />
            </button>
          </div>
        </header>
        <p>
          New detections open a ticket. Restore the device in Simulator and wait
          for a clear sample before resolving it.
        </p>
        {role === "Viewer" && <p>Read-only access</p>}
        {loadError && (
          <p role="alert">{loadError} · Refresh tickets to retry.</p>
        )}
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        {!!visible.length && <TriageHelp />}
        {!rows ? (
          loadError ? null : (
            <p role="status">Loading tickets…</p>
          )
        ) : !visible.length ? (
          <p>
            {rows.length
              ? "No tickets match these filters."
              : "No detections recorded yet."}
          </p>
        ) : (
          <div className="scroll">
            <table className="tickets">
              <thead>
                <tr>
                  {[
                    "Ticket / alert",
                    "Device / location",
                    "Signal & clearance",
                    "Status / owner",
                    "Action",
                    "Updated / opened (IST)",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody onKeyDown={moveRow}>
                {visible.map((t, i) => {
                  const action =
                    t.status === "Open"
                      ? "claim"
                      : t.status === "In progress" &&
                          !t.active &&
                          (t.owner === sessionStorage.username ||
                            role === "Administrator")
                        ? "resolve"
                        : null;
                  return (
                    <tr key={t.id} tabIndex={i === 0 ? 0 : -1}>
                      <td>
                        <code>#{t.id}</code> · Alert <code>#{t.alert}</code>
                        <strong>{t.issue}</strong>
                      </td>
                      <td>
                        {t.name} <code>#{t.device}</code>
                        <p>
                          {locationOf(data, t.device).building?.name} · {t.room}
                        </p>
                      </td>
                      <td>
                        <ClearanceRail ticket={t} />
                        <Badge>{t.active ? "Active" : "Cleared"}</Badge>
                      </td>
                      <td>
                        <Badge>{t.status}</Badge>
                        <p>{t.owner || "Unassigned"}</p>
                      </td>
                      <td>
                        {action && role !== "Viewer" ? (
                          <button
                            disabled={busy}
                            onClick={() =>
                              perform(async () => {
                                await api(
                                  "maintenance/" + t.id + "/" + action,
                                  "POST",
                                );
                              })
                            }
                          >
                            {action === "claim" ? "Claim" : "Resolve"}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <time dateTime={t.updated}>
                          Updated {ist(t.updated)}
                        </time>
                        <time dateTime={t.created}>
                          Opened {ist(t.created)}
                        </time>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="reports">
        <h2>Operations report</h2>
        <ExportScope />
        <ReportButtons />
      </section>
    </>
  );
}
