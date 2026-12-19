import assert from "node:assert/strict";
import test from "node:test";
import { inspect, TARGET, CAP } from "./meter.ts";
const csv = (s) => new File([s], "reading.csv", { type: "text/csv" });
const standard = "timestamp,power_kw\n";
const example = standard + "2026-01-01T00:00Z,2\n2026-01-01T00:30Z,3";

test("valid meter export retains its exact bytes and uses left-held kW", async () => {
  const source = csv(example);
  const { original, trimmed } = await inspect(source);
  assert.deepEqual(original, {
    rows: 2,
    interval: 1800,
    issues: [],
    energy: 1,
    profile: {
      start: Date.UTC(2026, 0, 1),
      end: Date.UTC(2026, 0, 1, 0, 30),
      peak: 3,
      ranges: [
        [2, 2],
        [3, 3],
      ],
    },
  });
  assert.equal(trimmed, undefined);
  assert.equal(await source.text(), example);
});
test("missing headers, ambiguous units and missing offsets are blocked", async () => {
  for (const name of ["power_w", "energy_kwh", "power_kw,kw"]) {
    await assert.rejects(
      inspect(csv(example.replace("power_kw", name))),
      /bad_header/,
    );
  }
  await assert.rejects(
    inspect(csv(example.replace("00:00Z", "00:00"))),
    /missing_tz/,
  );
  await assert.rejects(
    inspect(csv(example.replace("01-01", "02-30"))),
    /invalid_timestamp/,
  );
});
test("aliases, offsets, quoted columns, duplicate values, blank, NaN and negative rows", async () => {
  const input =
    'Date Time,Active Power (kW),note\r\n2026-01-01T06:00+05:30,4,"alpha,beta"\r\n2026-01-01T05:30+05:30,3,"two\nlines"\r\n2026-01-01T00:00Z,2,\n2026-01-01T00:05Z,-2,\n2026-01-01T00:10Z,NaN,\n2026-01-01T00:15Z,,\n';
  const f = csv(input),
    r = await inspect(f);
  assert.equal(r.dropped, 3);
  assert.equal(r.duplicates, 1);
  assert.ok(r.original.issues.includes("negative_power"));
  assert.equal(
    await r.trimmed.file.text(),
    standard + "2026-01-01T00:00:00Z,2\n2026-01-01T00:30:00Z,4\n",
  );
  assert.equal(r.trimmed.energy, 1);
  assert.equal(await f.text(), input);
});
test("deduplicate per device before combining simultaneous loads", async () => {
  const r = await inspect(
    csv(
      standard.trim() +
        ",device_id\n2026-01-01T00:00Z,2,A\n2026-01-01T00:00Z,4,B\n2026-01-01T00:00Z,1,A\n2026-01-01T00:30Z,2,B\n",
    ),
  );
  assert.equal(r.trimmed.energy, 2.5);
  assert.equal(r.combined, 1);
  assert.equal(r.duplicates, 1);
});
test("irregular intervals resample by elapsed time, not sample counts", async () => {
  const r = await inspect(csv(example + "\n2026-01-01T02:00Z,1"));
  assert.ok(r.original.issues.includes("non_monotonic_interval"));
  assert.equal(r.trimmed.interval, 3600);
  assert.equal(r.trimmed.energy, 5.5);
  assert.deepEqual((await inspect(r.trimmed.file)).original.issues, []);
});
test("whitespace-only records are discarded before the server receives the copy", async () => {
  const result = await inspect(csv(example + '\n   \n""\n'));
  assert.equal(result.dropped, 2);
  assert.equal(result.trimmed.rows, 2);
  assert.equal(result.trimmed.energy, 1);
  assert.ok(result.original.issues.includes("bad_header"));
});
test("gaps longer than a day require review", async () => {
  const r = await inspect(csv(example.replace("01-01T00:30", "01-03T00:30")));
  assert.deepEqual(r.original.issues, ["non_monotonic_interval"]);
  assert.equal(r.trimmed, undefined);
});
test("leading blanks and malformed rows cannot pass as an unchanged API file", async () => {
  const file = csv("\r\n" + example + "\n2026-01-01T01:00Z,5,extra\nNaN,6");
  const r = await inspect(file);
  assert.equal(r.dropped, 2);
  assert.ok(r.original.issues.includes("bad_header"));
  assert.ok(r.original.issues.includes("invalid_timestamp"));
  assert.equal(r.original.profile, undefined);
  assert.equal(r.trimmed.energy, 1);
  assert.deepEqual((await inspect(r.trimmed.file)).original.issues, []);
});
test("common meter headers keep just the required columns and convert offsets to UTC", async () => {
  const f = csv(
    "Reading Time,Total Power [kW],note\n2026-01-01T05:30+05:30,1.75,a\n2026-01-01T06:00+05:30,2,b",
  );
  const r = await inspect(f);
  assert.equal(
    await r.trimmed.file.text(),
    standard + "2026-01-01T00:00:00Z,1.75\n2026-01-01T00:30:00Z,2\n",
  );
  assert.equal(r.trimmed.profile.peak, 2);
  assert.equal(r.trimmed.interval, 1800);
});
test("a valid original over target remains selectable and its preview retains isolated peaks", async () => {
  const readings = Array.from(
    { length: 22001 },
    (_, i) =>
      new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString() +
      "," +
      (i === 12 ? 101 : 1),
  );
  const input = standard + readings.join("\n");
  const f = csv(input);
  assert.ok(f.size > TARGET && f.size < CAP);
  const r = await inspect(f);
  assert.deepEqual(r.original.issues, []);
  assert.equal(r.original.profile.ranges.length, 96);
  assert.equal(r.original.profile.ranges[0][1], 101);
  assert.ok(r.trimmed.file.size <= TARGET);
  assert.equal(r.trimmed.tail, 0);
  assert.ok(Math.abs(r.trimmed.energy - r.original.energy) < 1e-7);
  assert.equal(await f.text(), input);
});
test("a file beyond 2 MB becomes a regular series under budget without writing to disk", async () => {
  const rows = Array.from(
    { length: 90001 },
    (_, i) =>
      new Date(Date.UTC(2026, 0, 1) + 1000 * i).toISOString() +
      "," +
      (i % 2 ? 3 : 1),
  );
  const file = csv(standard + rows.join("\n"));
  assert.ok(file.size > CAP);
  const r = await inspect(file);
  assert.deepEqual(r.original.issues, ["file_too_large"]);
  assert.ok(r.trimmed.file.size <= TARGET);
  assert.equal(r.trimmed.tail, 0);
  assert.ok(r.trimmed.resampled);
  assert.ok(Math.abs(r.trimmed.energy - 50) < 1e-7);
  const second = await inspect(r.trimmed.file);
  assert.deepEqual(second.original.issues, []);
  assert.equal(second.original.interval, r.trimmed.interval);
});
