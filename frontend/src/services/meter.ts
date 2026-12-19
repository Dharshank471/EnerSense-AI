export const TARGET = 512_000;
export const CAP = 2_000_000;
const DAY = 86_400_000;
const UCI_INTERVAL = 600_000;
export const reasons = {
  bad_header:
    "Use timestamp,power_kw or an unmodified UCI 374 clean, train, validation or test CSV.",
  unreadable_file:
    "The browser could not read this file. Close any program locking it or choose an accessible copy from a processed run folder.",
  invalid_encoding:
    "This file is not valid UTF-8. Export a separate CSV in UTF-8 and try again.",
  uci_columns:
    "The original contains UCI energy readings in Wh. Upload the converted copy in kW.",
  uci_interval:
    "UCI 374 needs one reading every 10 minutes. Check for duplicate dates, missing rows or changes to the interval.",
  missing_tz:
    "Add Z or an explicit UTC offset to each ISO timestamp. Local time cannot be inferred.",
  invalid_timestamp:
    "Check the date and time. Use ISO 8601 with millisecond precision or coarser.",
  non_monotonic_interval:
    "Use at least two increasing timestamps at equal intervals of at most one day.",
  negative_power: "Remove negative power readings.",
  invalid_power: "Power must be a finite number between 0 and 1,000,000 kW.",
  file_too_large:
    "The upload limit is 2 MB. Use a trimmed copy or select a shorter period.",
};
export type Reason = keyof typeof reasons;
type Point = { time: number; kw: number };
export type Summary = {
  rows: number;
  interval: number | null;
  energy: number | null;
  issues: Reason[];
  profile?: {
    start: number;
    end: number;
    peak: number;
    ranges: [number, number][];
  };
};
export type Inspection = {
  original: Summary;
  trimmed?: Summary & { file: File; tail: number; resampled: boolean };
  dropped: number;
  duplicates: number;
  combined: number;
  uci?: { column: "Appliances" | "target_Wh"; unzoned: boolean };
};
type InspectionResult = { inspection: Inspection } | { error: string };

// A tab can outlive the versioned worker asset it was built with. The same
// parser is bundled into the page so a missing worker never invalidates a file.
export function startInspection(
  file: File,
  createWorker: () => Worker,
  report: (result: InspectionResult) => void,
) {
  let active = true;
  let worker: Worker | undefined;
  function cancel() {
    active = false;
    worker?.terminate();
  }
  function finish(result: InspectionResult) {
    if (!active) return;
    cancel();
    report(result);
  }
  function inspectLocally() {
    if (!active) return;
    worker?.terminate();
    worker = undefined;
    inspect(file).then(
      (inspection) => finish({ inspection }),
      (err: Error) => finish({ error: err.message }),
    );
  }
  if (file.size <= TARGET) {
    inspectLocally();
    return cancel;
  }
  try {
    const current = createWorker();
    worker = current;
    current.onmessage = ({ data }: MessageEvent<InspectionResult>) => {
      // Validation failures are conclusive. Only retry communication errors.
      if (current === worker) finish(data);
    };
    current.onerror = (event) => {
      event.preventDefault();
      if (current === worker) inspectLocally();
    };
    current.onmessageerror = () => {
      if (current === worker) inspectLocally();
    };
    current.postMessage(file);
  } catch {
    // Browsers can block worker creation or refuse to clone a File.
    inspectLocally();
  }
  return cancel;
}

const header = "timestamp,power_kw";
const powers = [
  "powerkw",
  "kw",
  "activepowerkw",
  "realpowerkw",
  "totalpowerkw",
  "meterpowerkw",
  "electricpowerkw",
  "demandkw",
  "loadkw",
  "powerkilowatts",
  "kilowatts",
  "kwpower",
  "power",
];
const times = [
  "timestamp",
  "timestamputc",
  "readingtime",
  "readingtimestamp",
  "measurementtime",
  "utctimestamp",
  "datetime",
  "datetimeutc",
  "time",
  "timeutc",
  "date",
  "recordedat",
  "ts",
];
const clean = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_()[\]-]/g, "");

// Quoted commas, escaped quotes and quoted newlines may occur in discarded columns.
function* records(text: string) {
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? "\n";
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(cell);
      cell = "";
      if (c !== ",") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        if (row.length > 1 || row[0] || closed) yield row;
        row = [];
      }
      closed = false;
    } else if (closed) throw Error("bad_header");
    else if (c === '"' && !cell) quoted = true;
    else cell += c;
  }
  if (quoted) throw Error("bad_header");
}
function parseTime(value: string): number {
  if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)) throw Error("missing_tz");
  const m =
    /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,3})0*)?)?(Z|[+-]\d\d:?\d\d)$/i.exec(
      value,
    );
  const time = Date.parse(value);
  if (
    !m ||
    !Number.isFinite(time) ||
    +m[1] < 1 ||
    +m[4] > 23 ||
    +m[3] > new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate() ||
    new Date(time).getUTCFullYear() < 1 ||
    new Date(time).getUTCFullYear() > 9999
  )
    throw Error("invalid_timestamp");
  return time;
}
function cadence(points: Point[]) {
  if (points.length < 2) return null;
  const step = points[1].time - points[0].time;
  return step > 0 &&
    step <= DAY &&
    points.every((p, i) => p.time === points[0].time + i * step)
    ? step
    : null;
}
// A bounded min/max envelope preserves short peaks in the local preview.
// No copy of the full measurement array needs to cross the worker boundary.
function profile(points: Point[]): NonNullable<Summary["profile"]> {
  const size = Math.min(96, points.length);
  const ranges: [number, number][] = [];
  let peak = 0;
  for (let i = 0; i < size; i++) {
    let low = Infinity,
      high = 0;
    const stop = Math.floor(((i + 1) * points.length) / size);
    for (let j = Math.floor((i * points.length) / size); j < stop; j++) {
      low = Math.min(low, points[j].kw);
      high = Math.max(high, points[j].kw);
    }
    peak = Math.max(peak, high);
    ranges.push([low, high]);
  }
  return { start: points[0].time, end: points.at(-1)!.time, peak, ranges };
}
function summary(points: Point[], issues: Reason[] = []): Summary {
  const step = cadence(points);
  return {
    rows: points.length,
    interval: step === null ? null : step / 1000,
    issues,
    profile: step === null ? undefined : profile(points),
    energy:
      step === null
        ? null
        : (points.reduce(
            (v, p, i) => (i === points.length - 1 ? v : v + p.kw),
            0,
          ) *
            step) /
          3600000,
  };
}
// Integrate the same left-held kW as the meter API. Avoid point sampling that loses short peaks' energy.
function regularize(points: Point[], bins: number) {
  const start = points[0].time,
    end = points.at(-1)!.time;
  const step = Math.floor((end - start) / bins);
  if (step > DAY) throw Error("file_too_large");
  let cursor = start,
    index = 0;
  const output: Point[] = [];
  for (let i = 0; i < bins; i++) {
    const until = start + (i + 1) * step;
    let sum = 0;
    while (cursor < until) {
      const right = Math.min(until, points[index + 1].time);
      sum += (right - cursor) * points[index].kw;
      cursor = right;
      if (cursor === points[index + 1].time) index++;
    }
    output.push({
      time: start + i * step,
      kw: Math.min(1e6, Number((sum / step).toPrecision(13))),
    });
  }
  output.push({ time: cursor, kw: points[index].kw });
  return { output, tail: (end - cursor) / 1000 };
}
function copy(points: Point[], filename = "meter-utc.csv") {
  const span = points.at(-1)!.time - points[0].time;
  let bins = Math.min(points.length - 1, Math.floor(TARGET / 24));
  const regular = cadence(points);
  while (bins > 0) {
    // Prefer a cadence that includes both endpoints without greatly reducing detail.
    const minimum = Math.max(Math.ceil(span / DAY), Math.ceil(bins * 0.75));
    for (let candidate = bins; candidate >= minimum; candidate--) {
      if (span % candidate === 0) {
        bins = candidate;
        break;
      }
    }
    const resampled = !regular || bins !== points.length - 1;
    const { output, tail } = resampled
      ? regularize(points, bins)
      : { output: points, tail: 0 };
    const lines = output.map(
      (p) => new Date(p.time).toISOString().replace(".000Z", "Z") + "," + p.kw,
    );
    const file = new File([header + "\n" + lines.join("\n") + "\n"], filename, {
      type: "text/csv",
    });
    if (file.size <= TARGET)
      return { ...summary(output), file, tail, resampled };
    bins = Math.min(bins - 1, Math.floor(((bins * TARGET) / file.size) * 0.98));
    if (bins * DAY < span) throw Error("file_too_large");
  }
  throw Error("file_too_large");
}

// Recognize the project's UCI 374 layouts by their feature columns. A filename
// or an arbitrary "date" column alone must never imply units or a time zone.
function uciColumn(
  keys: string[],
): NonNullable<Inspection["uci"]>["column"] | undefined {
  const unique = (key: string) =>
    keys.includes(key) && keys.indexOf(key) === keys.lastIndexOf(key);
  if (!unique("date") || keys.some((k) => powers.includes(k))) return;
  if (
    ["appliances", "lights", "t1", "rh1"].every(unique) &&
    !keys.includes("targetwh")
  )
    return "Appliances";
  if (
    ["targetwh", "applianceslag1", "whlag144", "whmean6"].every(unique) &&
    !keys.includes("appliances")
  )
    return "target_Wh";
}

function inspectUci(
  csv: Iterable<string[]>,
  keys: string[],
  column: NonNullable<Inspection["uci"]>["column"],
  file: File,
  issues: Set<Reason>,
): Inspection {
  const t = keys.indexOf("date"),
    p = keys.indexOf(clean(column));
  const points: Point[] = [];
  let unzoned: boolean | undefined;
  for (const row of csv) {
    if (row.length !== keys.length) throw Error("bad_header");
    const date = row[t].trim(),
      value = row[p].trim();
    if (!date) throw Error("invalid_timestamp");
    const naive = !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(date);
    if (unzoned !== undefined && naive !== unzoned) throw Error("missing_tz");
    unzoned = naive;
    // Preserve the unzoned research clock on a fixed UTC replay timeline.
    // Never let the browser's local zone or daylight saving change the cadence.
    const time = parseTime(date.replace(" ", "T") + (naive ? "Z" : ""));
    const wh = Number(value);
    if (wh < 0) throw Error("negative_power");
    if (
      !/^[+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ||
      !Number.isFinite(wh)
    )
      throw Error("invalid_power");
    const kw = (wh * 6) / 1000;
    if (kw > 1e6) throw Error("invalid_power");
    points.push({ time, kw });
  }
  points.sort((a, b) => a.time - b.time);
  if (cadence(points) !== UCI_INTERVAL) throw Error("uci_interval");
  const rows = points.length;
  // Each Wh record represents a complete interval. The API integrates up to,
  // but excludes, the final timestamp. Close the last interval explicitly.
  const last = points[rows - 1];
  points.push({ time: last.time + UCI_INTERVAL, kw: last.kw });
  issues.add("uci_columns");
  const name = file.name.replace(/\.csv$/i, "");
  const split = /^(clean|train|validation|test)$/i.test(name)
    ? "-" + name.toLowerCase()
    : "";
  return {
    original: { ...summary(points, [...issues]), rows },
    trimmed: copy(points, "uci374" + split + "-meter-utc.csv"),
    uci: { column, unzoned: !!unzoned },
    dropped: 0,
    duplicates: 0,
    combined: 0,
  };
}

export async function inspect(file: File): Promise<Inspection> {
  const issues = new Set<Reason>();
  if (file.size > CAP) issues.add("file_too_large");
  const bytes = await file.arrayBuffer().catch(() => {
    throw Error("unreadable_file");
  });
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw Error("invalid_encoding");
  }
  const csv = records(text);
  const names = csv.next().value;
  if (!names) throw Error("bad_header");
  const keys = names.map(clean);
  const column = uciColumn(keys);
  if (column) return inspectUci(csv, keys, column, file, issues);
  function find(list: string[]) {
    const matches = keys.flatMap((key, i) => (list.includes(key) ? [i] : []));
    if (matches.length !== 1) throw Error("bad_header");
    return matches[0];
  }
  const t = find(times),
    p = find(powers),
    id = keys.indexOf("deviceid");
  if (
    names.length !== 2 ||
    names.join(",") !== header ||
    /^\s*[\r\n]/.test(text) ||
    /\r(?!\n)/.test(text)
  )
    issues.add("bad_header");
  let rows = 0,
    dropped = 0,
    duplicates = 0,
    combined = 0,
    prev = 0,
    step = 0;
  const values = new Map<number, number>();
  const devices = new Map<string, number>();
  for (const row of csv) {
    rows++;
    if (row.length !== names.length) {
      issues.add("bad_header");
      dropped++;
      continue;
    }
    const date = row[t]?.trim(),
      power = row[p]?.trim();
    if (
      !date ||
      /^nan$/i.test(date) ||
      !power ||
      !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(power) ||
      !Number.isFinite(+power) ||
      +power > 1e6 ||
      +power < 0
    ) {
      issues.add(
        !date || /^nan$/i.test(date)
          ? "invalid_timestamp"
          : +power < 0
            ? "negative_power"
            : "invalid_power",
      );
      dropped++;
      continue;
    }
    const time = parseTime(date);
    if (date !== row[t] || date.endsWith("z")) issues.add("invalid_timestamp");
    if (rows === 2) step = time - prev;
    if (rows > 1 && (time - prev !== step || step <= 0 || step > DAY))
      issues.add("non_monotonic_interval");
    prev = time;
    const kw = Number(power);
    if (id >= 0) {
      const key = time + "/" + (row[id] ?? "").trim();
      const prior = devices.get(key);
      if (prior !== undefined) duplicates++;
      else if (values.has(time)) combined++;
      devices.set(key, kw);
      values.set(time, (values.get(time) ?? 0) - (prior ?? 0) + kw);
    } else {
      if (values.has(time)) duplicates++;
      values.set(time, kw);
    }
  }
  const points = Array.from(values, ([time, kw]) => ({ time, kw })).sort(
    (a, b) => a.time - b.time,
  );
  if (points.some((r) => r.kw > 1e6)) throw Error("invalid_power");
  const longGap = points.some(
    (r, i) => i > 0 && r.time - points[i - 1].time > DAY,
  );
  if (points.length < 2 || longGap) issues.add("non_monotonic_interval");
  const ordered = !issues.has("non_monotonic_interval") && !dropped;
  const original = { ...summary(points, [...issues]), rows };
  if (!ordered) {
    original.interval = null;
    original.energy = null;
    original.profile = undefined;
  }
  const result: Inspection = { original, dropped, duplicates, combined };
  if (points.length >= 2 && !longGap && (issues.size || file.size > TARGET)) {
    try {
      result.trimmed = copy(points);
    } catch (e) {
      if (!issues.size) return result;
      if ((e as Error).message !== "file_too_large") throw e;
      if (!issues.has("file_too_large")) original.issues.push("file_too_large");
    }
  }
  return result;
}
