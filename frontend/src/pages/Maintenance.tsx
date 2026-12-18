import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, RefreshCw } from "lucide-react";
import { api } from "../services/api";
type Ticket = {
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

export default function Maintenance({ tick }: { tick?: string }) {
  const [rows, set] = useState<Ticket[]>([]),
    [filter, show] = useState("All"),
    [error, fail] = useState(""),
    [busy, working] = useState(false),
    [revision, refresh] = useState(0);
  const role = sessionStorage.role;
  useEffect(() => {
    let valid = true;
    api("maintenance")
      .then((items) => {
        if (valid) set(items);
      })
      .catch((e) => {
        if (valid) fail(e.message);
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
  function download(kind: string) {
    perform(async () => {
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
    });
  }
  const visible = rows.filter(
    (r) =>
      filter === "All" ||
      (filter === "Active signals" ? r.active : r.status === filter),
  );
  return (
    <>
      <section>
        <h2>Operations report</h2>
        <p>
          Lifetime simulated energy, maintenance history and a separate UCI
          forecast comparison. Downloads include all tickets.
        </p>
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
      </section>
      <div className="cards">
        {["Active signals", "Open", "In progress", "Resolved"].map((k) => (
          <section key={k}>
            <p>{k}</p>
            <b>
              {
                rows.filter((r) =>
                  k === "Active signals" ? r.active : r.status === k,
                ).length
              }
            </b>
          </section>
        ))}
      </div>
      <section>
        <header>
          <h2>Maintenance tickets</h2>
          <div className="flex gap-2">
            <select
              aria-label="Ticket filter"
              value={filter}
              onChange={(e) => show(e.target.value)}
            >
              {["All", "Active signals", "Open", "In progress", "Resolved"].map(
                (k) => (
                  <option key={k}>{k}</option>
                ),
              )}
            </select>
            <button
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
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        {!visible.length ? (
          <p>No matching tickets.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Ticket",
                    "Device",
                    "Alert",
                    "Signal",
                    "Status",
                    "Owner",
                    "Action",
                    "Opened",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => {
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
                    <tr key={t.id}>
                      <td>#{t.id}</td>
                      <td>
                        {t.name} #{t.device}
                        <br />
                        {t.room}
                      </td>
                      <td>{t.issue}</td>
                      <td className={t.active ? "bad" : "good"}>
                        {t.active ? "Active" : "Cleared"}
                      </td>
                      <td>{t.status}</td>
                      <td>{t.owner || "Unassigned"}</td>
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
                      <td>{new Date(t.created).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
