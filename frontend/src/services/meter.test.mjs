import assert from "node:assert/strict";
import test from "node:test";
import { inspect, startInspection, TARGET, CAP } from "./meter.ts";
import { ist, parseIstInput, timestampMs } from "./time.ts";
const csv = (s) => new File([s], "reading.csv", { type: "text/csv" });
const standard = "timestamp,power_kw\n";
const example = standard + "2026-01-01T00:00Z,2\n2026-01-01T00:30Z,3";
const review = (file, createWorker) =>
  new Promise((resolve) => startInspection(file, createWorker, resolve));

test("IST clock, samples and chart ticks agree across midnight and year-end", () => {
  const ms = Date.UTC(2025, 11, 31, 18, 30);
  assert.equal(ist(ms - 1), "2025-12-31 23:59:59");
  for (const value of [
    ms,
    new Date(ms),
    "2025-12-31 18:30:00",
    "2025-12-31T18:30:00.000000",
    "2025-12-31T18:30:00Z",
    "2026-01-01T00:00:00+05:30",
    "2025-12-31T10:30:00-08:00",
  ]) {
    assert.equal(timestampMs(value), ms);
    assert.equal(ist(value), "2026-01-01 00:00:00");
  }
});

test("IST filter bounds map back to the displayed second", () => {
  const value = "2024-03-01T00:00:05";
  const ms = parseIstInput(value);
  assert.equal(ms, Date.parse("2024-02-29T18:30:05Z"));
  assert.equal(ist(ms + 999), value.replace("T", " "));
  assert.equal(parseIstInput("2024-03-01T00:00"), ms - 5000);
});

test("meter preview uses IST while normalized CSV retains UTC and energy", async () => {
  const { trimmed } = await inspect(
    csv("time,kw\n2026-01-01T05:30:00+05:30,2\n2026-01-01T06:00:00+05:30,3"),
  );
  assert.equal(ist(trimmed.profile.start), "2026-01-01 05:30:00");
  assert.equal(ist(trimmed.profile.end), "2026-01-01 06:00:00");
  assert.equal(trimmed.energy, 1);
  assert.match(await trimmed.file.text(), /2026-01-01T00:00:00Z,2/);
});

test("upload-ready copies preview without a worker", async () => {
  let created = false;
  const result = await review(csv(example), () => {
    created = true;
    throw Error("Worker unavailable");
  });
  assert.equal(created, false);
  assert.equal(result.inspection.original.energy, 1);
});

test("large file preview recovers from worker startup, load and message failures", async () => {
  const file = csv(example + "\n".repeat(TARGET));
  for (const failure of ["startup", "load", "message", "clone"]) {
    let terminated = 0;
    const result = await review(file, () => {
      if (failure === "startup") throw Error("Worker blocked");
      return {
        terminate() {
          terminated++;
        },
        postMessage() {
          if (failure === "clone") throw Error("Cannot clone file");
          queueMicrotask(() => {
            if (failure === "load") this.onerror(new Event("error"));
            else this.onmessageerror();
          });
        },
      };
    });
    assert.equal(terminated, failure === "startup" ? 0 : 1);
    assert.equal(result.inspection.trimmed.energy, 1);
    assert.ok(result.inspection.trimmed.file.size <= TARGET);
  }
});

test("the fallback retains file-specific validation and ignores discarded selections", async () => {
  const blocked = () => {
    throw Error("Worker blocked");
  };
  const invalid = csv(example.replace("00:00Z", "00:00") + "\n".repeat(TARGET));
  assert.deepEqual(await review(invalid, blocked), { error: "missing_tz" });
  const results = [];
  const cancel = startInspection(csv(example), blocked, (result) =>
    results.push(result),
  );
  cancel();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(results, []);
});

test("worker validation errors do not trigger another read", async () => {
  const file = {
    size: TARGET + 1,
    arrayBuffer: () => assert.fail("unexpected read"),
  };
  const result = await review(file, () => ({
    postMessage() {
      this.onmessage({ data: { error: "negative_power" } });
    },
    terminate() {},
  }));
  assert.deepEqual(result, { error: "negative_power" });
});

const appliances =
  "date,Appliances,lights,T1,RH_1\r\n" +
  "2016-01-11 17:00:00,60,30,19.89,47.6\r\n" +
  "2016-01-11 17:10:00,120,0,19.89,47.6\r\n";

test("UCI clean data becomes average kW with a closing timestamp for the final Wh interval", async () => {
  const input = csv("\uFEFF" + appliances);
  const r = await inspect(input);
  assert.deepEqual(r.uci, { column: "Appliances", unzoned: true });
  assert.equal(r.original.rows, 2);
  assert.deepEqual(r.original.issues, ["uci_columns"]);
  assert.equal(r.trimmed.rows, 3);
  assert.equal(r.trimmed.interval, 600);
  assert.equal(r.trimmed.energy, 0.18);
  assert.equal(
    await r.trimmed.file.text(),
    standard +
      "2016-01-11T17:00:00Z,0.36\n2016-01-11T17:10:00Z,0.72\n2016-01-11T17:20:00Z,0.72\n",
  );
  assert.deepEqual((await inspect(r.trimmed.file)).original.issues, []);
});

test("UCI training, validation and test splits use target_Wh, never lagged features", async () => {
  const data =
    "date,Appliances_lag1,Wh_lag144,Wh_mean6,target_Wh\n" +
    "2016-01-12 17:10:00+05:30,900,400,300,60\n" +
    "2016-01-12 17:00:00+05:30,250,350,800,50\n";
  for (const name of ["train", "validation", "test"]) {
    const r = await inspect(new File([data], name + ".csv"));
    assert.deepEqual(r.uci, { column: "target_Wh", unzoned: false });
    assert.equal(r.trimmed.file.name, "uci374-" + name + "-meter-utc.csv");
    assert.equal(r.trimmed.interval, 600);
    assert.equal(r.trimmed.profile.start, Date.UTC(2016, 0, 12, 11, 30));
    assert.ok(Math.abs(r.trimmed.energy - 0.11) < 1e-10);
    assert.equal(r.trimmed.profile.peak, 0.36);
  }
});

test("UCI recognition rejects ambiguous headers, missing intervals and mixed offsets", async () => {
  for (const input of [
    appliances.replace("lights", "Appliances"),
    appliances.replace("Appliances", "Appliances_lag1"),
    "date,target_Wh\n2016-01-01 00:00:00,5",
  ]) {
    await assert.rejects(inspect(new File([input], "train.csv")), /bad_header/);
  }
  await assert.rejects(
    inspect(csv(appliances.replace("17:10", "17:20"))),
    /uci_interval/,
  );
  await assert.rejects(
    inspect(csv(appliances.replace("17:10:00", "17:10:00Z"))),
    /missing_tz/,
  );
  await assert.rejects(
    inspect(csv(appliances.replace(",60,", ",-60,"))),
    /negative_power/,
  );
  await assert.rejects(
    inspect(csv(appliances.replace(",60,", ",NaN,"))),
    /invalid_power/,
  );
});

test("file access errors and invalid UTF-8 are distinct from unsupported headers", async () => {
  await assert.rejects(
    inspect(new File([new Uint8Array([0xff, 0xfe, 0x41, 0])], "bytes.csv")),
    /invalid_encoding/,
  );
  await assert.rejects(
    inspect({
      size: 100,
      arrayBuffer: async () => {
        throw new Error("locked");
      },
    }),
    /unreadable_file/,
  );
});

test("a large UCI split loses feature columns while retaining all 10-minute energy intervals", async () => {
  const count = 13713;
  const data = Array.from(
    { length: count },
    (_, i) =>
      new Date(Date.UTC(2016, 0, 12, 17) + i * 600000)
        .toISOString()
        .slice(0, 19) +
      ",170,300,120,50," +
      "0".repeat(130),
  );
  const input =
    "date,Appliances_lag1,Wh_lag144,Wh_mean6,target_Wh,extra\n" +
    data.join("\n");
  const file = new File([input], "train.csv");
  assert.ok(file.size > CAP);
  const r = await inspect(file);
  assert.ok(r.original.issues.includes("file_too_large"));
  assert.ok(r.trimmed.file.size <= TARGET);
  assert.equal(r.trimmed.rows, count + 1);
  assert.equal(r.trimmed.resampled, false);
  assert.ok(Math.abs(r.trimmed.energy - count * 0.05) < 1e-7);
  assert.deepEqual((await inspect(r.trimmed.file)).original.issues, []);
  assert.equal(await file.text(), input);
});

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
