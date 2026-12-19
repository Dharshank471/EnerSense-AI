// API timestamps without a suffix represent UTC. Meter files are validated
// separately and must include their own offset before reaching these helpers.
export function timestampMs(value: string | number | Date): number {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : iso + "Z");
}

const indiaClock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function ist(value: string | number | Date): string {
  const instant = timestampMs(value);
  if (!Number.isFinite(instant)) return "—";
  const { year, month, day, hour, minute, second } = Object.fromEntries(
    indiaClock.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

// datetime-local has no offset. The dashboard always accepts India Standard Time.
export function parseIstInput(value: string): number {
  return Date.parse(value + "+05:30");
}
