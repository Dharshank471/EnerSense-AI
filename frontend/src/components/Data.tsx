import { moveRow, TriageHelp } from "./Triage";
import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
} from "lucide-react";

export type Row = Record<string, any>;
export function utc(t: string | number) {
  const date = new Date(
    typeof t === "string" && !/(Z|[+-]\d\d:\d\d)$/.test(t) ? t + "Z" : t,
  );
  return date.toISOString().slice(0, 19).replace("T", " ");
}
export function locationOf(data: Row, id: number) {
  const device = data.devices.find((d: Row) => d.id === id);
  const room = data.rooms.find((r: Row) => r.id === device?.room_id);
  const floor = data.floors.find((f: Row) => f.id === room?.floor_id);
  const building = data.buildings.find((b: Row) => b.id === floor?.building_id);
  return { device, room, floor, building };
}
export function Badge({ children, tone }: { children: string; tone?: string }) {
  const style =
    tone ??
    (["On", "Normal", "Resolved", "Cleared", "completed"].includes(children)
      ? "good"
      : ["Off", "Offline sensor", "Open", "In progress"].includes(children)
        ? "neutral"
        : ["Stuck sensor", "Unexpected nighttime usage"].includes(children)
          ? "warning"
          : "bad");
  return <span className={"badge " + style}>{children}</span>;
}
export function Readings({
  data,
  rows,
  limit = 15,
}: {
  data: Row;
  rows: Row[];
  limit?: number;
}) {
  const [sort, order] = useState({ key: "", direction: 1 }),
    [page, setPage] = useState(0);
  const columns = [
    ["name", "Device"],
    ["status", "Status"],
    ["power_kw", "Power (kW)"],
    ["energy_kwh", "Energy (Wh)"],
    ["voltage", "V"],
    ["current", "A"],
    ["power_factor", "PF"],
    ["temperature", "°C"],
    ["humidity", "RH %"],
    ["occupancy", "People"],
    ["timestamp", "Sample (UTC)"],
  ];
  const list = rows.map((r): Row => {
    const { room, device } = locationOf(data, r.device_id);
    return { ...r, name: [room?.name, device?.name].join(" / ") };
  });
  if (sort.key)
    list.sort((a, b) => {
      const x = a[sort.key],
        y = b[sort.key];
      return (
        (typeof x === "number" ? x - y : String(x).localeCompare(y)) *
        sort.direction
      );
    });
  const start =
    Math.min(page, Math.max(0, Math.ceil(list.length / limit) - 1)) * limit;
  if (!rows.length)
    return (
      <p className="empty">
        {data.latest.length
          ? "No readings for this selection."
          : "Start the simulator to collect the first readings."}
      </p>
    );
  return (
    <>
      <TriageHelp />
      <div className="scroll">
        <table className="readings">
          <thead>
            <tr>
              {columns.map(([key, title], i) => {
                const active = sort.key === key,
                  Icon = active
                    ? sort.direction === 1
                      ? ArrowUp
                      : ArrowDown
                    : ArrowUpDown;
                return (
                  <th
                    key={key}
                    className={i > 1 && i < 10 ? "number" : ""}
                    aria-sort={
                      !active
                        ? "none"
                        : sort.direction === 1
                          ? "ascending"
                          : "descending"
                    }
                  >
                    <button
                      className="plain sort"
                      onClick={() => {
                        order({ key, direction: active ? -sort.direction : 1 });
                        setPage(0);
                      }}
                    >
                      {title}
                      <Icon size={13} />
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody onKeyDown={moveRow}>
            {list.slice(start, start + limit).map((r, i) => (
              <tr key={r.device_id} tabIndex={i === 0 ? 0 : -1}>
                <td>{r.name}</td>
                <td>
                  <Badge>{r.status}</Badge>
                </td>
                {[
                  r.power_kw,
                  r.energy_kwh * 1000,
                  r.voltage,
                  r.current,
                  r.power_factor,
                  r.temperature,
                  r.humidity,
                  r.occupancy,
                ].map((n, i) => (
                  <td className="number" key={i}>
                    {n.toFixed(i < 2 ? 4 : 2)}
                  </td>
                ))}
                <td>{utc(r.timestamp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list.length > limit && (
        <div className="pager">
          {start + 1}–{Math.min(start + limit, list.length)} of {list.length}{" "}
          devices
          <button
            className="secondary icon"
            aria-label="Previous readings"
            disabled={!start}
            onClick={() => setPage(start / limit - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="secondary icon"
            aria-label="Next readings"
            disabled={start + limit >= list.length}
            onClick={() => setPage(start / limit + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
export function Metric({
  label,
  value,
  unit,
  note,
  critical,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  note: ReactNode;
  critical?: boolean;
}) {
  return (
    <section className="metric">
      <div>{label}</div>
      <div className="amount">
        <b className={critical ? "bad" : ""}>{value}</b> {unit}
      </div>
      <p>{note}</p>
    </section>
  );
}
