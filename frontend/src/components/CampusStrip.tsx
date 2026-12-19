import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, X, TriangleAlert } from "lucide-react";
import { type Row } from "./Data";
import { ist } from "../services/time";
import type { Ticket } from "../pages/Maintenance";
import { Scope } from "./Scope";

type Props = {
  data: Row;
  building: number;
  incidents?: Ticket[];
  faultError: boolean;
  jump: (id: number) => void;
};
export function CampusStrip({
  data,
  building,
  incidents,
  faultError,
  jump,
}: Props) {
  const [roomId, open] = useState<number>();
  const drawer = useRef<HTMLDialogElement>(null);
  const room = data.rooms.find((r: Row) => r.id === roomId);
  useEffect(() => {
    if (roomId !== undefined && room) drawer.current?.showModal();
    else drawer.current?.close();
  }, [roomId, room?.id]);
  const samples = new Map<number, Row>(
    data.latest.map((s: Row) => [s.device_id, s]),
  );
  const faults = new Map(
    incidents?.filter((t) => t.active).map((t) => [t.device, t]),
  );
  const floors: Row[] = data.floors.filter(
    (f: Row) => !building || f.building_id === building,
  );
  const rooms: Row[] = data.rooms.filter((r: Row) =>
    floors.some((f) => r.floor_id === f.id),
  );
  const devices = (id: number): Row[] =>
    data.devices.filter((d: Row) => d.room_id === id);
  function roomLoad(r: Row) {
    const list = devices(r.id);
    return {
      room: r,
      count: list.filter((d) => faults.has(d.id)).length,
      sampled: list.filter((d) => samples.has(d.id)).length,
      total: list.length,
      active: list.reduce(
        (sum, d) => sum + (samples.get(d.id)?.power_kw ?? 0),
        0,
      ),
      rating: list.reduce((sum, d) => sum + d.watts / 1000, 0),
    };
  }
  return (
    <section className="strip">
      <header>
        <h2>Floor register</h2>
        <span>
          {floors.length} floors · {rooms.length} rooms
        </span>
      </header>
      <Scope
        source="Campus Sim"
        window="Active / rated power (kW) · Select a room"
      />
      {data.buildings
        .filter((b: Row) => !building || b.id === building)
        .map((b: Row) => (
          <div key={b.id}>
            {data.buildings.length > 1 && <h3>{b.name}</h3>}
            {floors
              .filter((f) => f.building_id === b.id)
              .reverse()
              .map((f) => {
                const loads = rooms
                  .filter((r) => r.floor_id === f.id)
                  .map(roomLoad);
                const measured = loads.some((r) => r.sampled);
                const partial =
                  measured && loads.some((r) => r.sampled < r.total);
                const active = loads.reduce((sum, r) => sum + r.active, 0);
                const rated = loads.reduce((sum, r) => sum + r.rating, 0);
                return (
                  <div className="floor" key={f.id}>
                    <div className="floor-line">
                      <h3>{f.name}</h3>
                      <code>
                        {partial && "Partial · "}
                        {measured ? active.toFixed(3) : "—"} /{" "}
                        {+rated.toFixed(3)} kW
                      </code>
                    </div>
                    <div className="rooms">
                      {loads.map(
                        ({
                          room: r,
                          active,
                          rating,
                          count,
                          sampled: n,
                          total,
                        }) => {
                          return (
                            <button
                              key={r.id}
                              className={"room" + (count ? " flagged" : "")}
                              aria-haspopup="dialog"
                              aria-label={`${r.name}, ${n ? active.toFixed(3) + " kW" : "no reading"} of ${+rating.toFixed(3)} kW rated, ${n} of ${total} devices sampled, ${incidents ? count + " flagged" : "fault status pending"}`}
                              onClick={() => open(r.id)}
                            >
                              <span>
                                {r.name}{" "}
                                {count > 0 && (
                                  <em>
                                    <TriangleAlert />
                                    {count}
                                  </em>
                                )}
                              </span>
                              <code>
                                {n ? active.toFixed(3) : "—"}{" "}
                                <span>/ {+rating.toFixed(3)}</span>
                              </code>
                              <span className="load-track">
                                <i
                                  style={{
                                    width: rating
                                      ? Math.min(100, (active / rating) * 100) +
                                        "%"
                                      : "0",
                                  }}
                                />
                              </span>
                              {n > 0 && n < total && (
                                <small>Partial sample</small>
                              )}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        ))}
      {!floors.length && <p>No floors in this building.</p>}
      {!incidents && (
        <p>
          {faultError
            ? "Fault status unavailable. Refresh tickets in Maintenance."
            : "Waiting for fault status…"}
        </p>
      )}
      <dialog
        ref={drawer}
        onClose={() => open(undefined)}
        aria-labelledby="room-detail"
        className="drawer"
      >
        <header>
          <h2 id="room-detail">{room?.name}</h2>
          <button
            className="icon plain"
            aria-label="Close room"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
        </header>
        <Scope source="Campus Sim" window="Latest device readings · IST" />
        {room &&
          devices(room.id).map((d) => {
            const s = samples.get(d.id),
              alert = faults.get(d.id);
            return (
              <button
                key={d.id}
                className="device-jump"
                onClick={() => {
                  drawer.current?.close();
                  jump(d.id);
                }}
              >
                <span>
                  <strong>
                    {d.name} <code>#{d.id}</code>
                  </strong>
                  <span className={alert ? "bad" : ""}>
                    {alert?.issue ?? s?.status ?? "No reading"}
                    {alert && " · Ticket #" + alert.id}
                  </span>
                  {s && <time>{ist(s.timestamp)} IST</time>}
                </span>
                <code>
                  {s ? s.power_kw.toFixed(3) : "—"} / {d.watts / 1000} kW
                </code>
                <ArrowUpRight />
              </button>
            );
          })}
        {room && !devices(room.id).length && <p>No devices assigned.</p>}
        <p>Select equipment to open its live readings.</p>
      </dialog>
    </section>
  );
}
