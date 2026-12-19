# EnerSense AI frontend verification

Run these commands from the project root with the existing Python environment and Node.js 24. The meter tests use Node's built-in runner and in-memory files. The build includes TypeScript checking. The Edge workflow uses its own browser profile and temporary SQLite database.

```powershell
node --test frontend/src/services/meter.test.mjs
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe tests\browser_check.py
```

## Workbench checks

The clock, readings, trend filters, forecast targets, tickets, pipeline history and meter previews use India Standard Time (Asia/Kolkata, UTC+05:30). Test with another browser time zone selected. A reading at `2025-12-31T18:30:00Z` should display as `2026-01-01 00:00:00 IST`. Set both date filter fields to that IST second and verify the reading remains visible. Check both chart ticks and tooltips.

For UCI 374, replay and split timestamps follow the same UTC replay convention as the meter converter, displayed in IST. Raw research previews and daily totals retain their source dates. Confirm that downloaded CSVs and server-generated reports still use UTC. The existing Node test command covers IST conversion, filter bounds and meter export consistency.

- **Campus** groups the dashboard, live readings and simulator. Verify the default floor register shows three floors and nine rooms. Select a room, then equipment, and confirm the live view filters to its device ID. Escape closes the drawer. Stored readings remain visible while the stream reconnects.
- **Operations** groups fault detection and maintenance. Tab to a row, then use the arrow keys, Home or End. Tab moves to available actions. Trigger an excessive load, claim the ticket, restore the device and wait for clearance before resolving. Also try restoration before claiming. The display tracks clearance separately from ownership. Exports cover lifetime campus totals, all tickets and UCI 374 test scores.
- **Research** groups forecasts, external validation, preprocessing and meter uploads where permitted. Verify the displayed MAE difference is model minus persistence on the same split. The saved correction improves on UCI 374 test persistence by 2.95 Wh. Persistence leads on the UCI 235 transfer by 5.22 Wh. The chart always replays the last test day, even when the metric selector displays validation.
- **Inventory** contains buildings, floors, rooms and devices. Account and sign-out actions are under the initials menu. Check viewer permissions with a separate temporary account.
- Check light and dark themes, keyboard focus, horizontal scrolling within large tables, and the workspace tabs on desktop, tablet and mobile. The timestamped campus trend holds up to 60 recent samples. Only forecasts received during this browser session are available for the overlay.
- Compare the graduated campus gauge with the sum of the room ratings. The gauge shows a percentage of equipment ratings. Floor totals label partial samples. Stop and resume the simulator and check for a break between readings more than eight seconds apart.
- From a flagged device, choose **Review tickets**. Verify that only the selected device is shown. Use **Show all devices** to remove that restriction. The queue buttons and phone dropdown should show counts for the current selection. Confirm that the four rail markers can show clearance before a claim.
- Click a method name in the UCI 374 comparison to change the forecast and replay. MAE bars use a zero line at persistence. Bars to the left indicate lower error. The RMSE and R² columns also show signed differences. On phones, numeric differences remain available when there is no room for the bars.

## Upload verification

Select a prepared file in `frontend/exports/` and choose **Upload original**. Up to 512,000 bytes, inspection runs in the page. For larger inputs, block the worker script in Edge and confirm that the page still previews the same rows, interval and energy. Clear the block and repeat. Removing a file must discard any delayed response. A hard refresh loads the latest compiled client after a rebuild.

The existing Edge workflow looks for 1.0000 kWh after file selection. This now checks the local preview. Verify the actual upload separately in the browser network panel.

1. Select a CSV. Check that no request reaches `/api/v1/meters/analyze` before confirmation. Choose Original or Trimmed copy, then upload. Only a valid selection at or below the 2,000,000-byte API cap can be sent.
2. For a read-only check with `datasets/simulated/week.csv`, expect 6,048 source rows and 2,016 UTC timestamps with 300 seconds between samples. Compare the file hash before and after. The copy combines distinct device IDs at a timestamp after keeping the last valid row per device. Without a device ID, the last valid observation at each timestamp wins.
3. For larger or irregular files, compare the 512,000-byte target, selected cadence and energy preview with the server response. A worker normalizes recognized columns to UTC and kW. It uses time-weighted means over the intervals, holding power constant to the next reading. Gaps over a day and timestamps without offsets need correction. Coarser averages may hide peaks. Any uncovered fraction at the end is reported before upload.
4. Try an invalid header, a missing offset, duplicates, unsorted rows, negative readings and a file over the API cap. Confirm the original has specific reasons for rejection. Switching versions clears earlier results. Removing the file discards the in-memory preview.
5. Compare the local min–max trace and the server response. The local preview groups the full selected series into at most 96 ranges. The server computes energy and peak over the entire upload and plots its last 144 samples at most. **Save trimmed CSV** exports all prepared rows as a separate file. It should not send an analysis request.
6. Disconnect the WebSocket during upload review. After connectivity returns, choose **Reconnect now** and verify that the file, selected version and local preview are retained. Check the page in both themes at 390 px and desktop widths.

The Node tests cover valid originals, validation errors, malformed records, alias mapping, UTC offsets, deduplication, device aggregation, regularization, short peaks and the two size thresholds. They never open the simulator fixture. For the optional local fixture check, compare `Get-FileHash datasets/simulated/week.csv` before and after. Never save a copy over the fixture.

### Processed UCI 374 uploads

In **Research → Meter CSV**, choose a CSV from `datasets/processed/uci374` or its pipeline output folder. If Windows prevents the browser from reading a file, select an accessible copy in a `run-*` folder. Check **Trimmed copy**, then **Upload trimmed copy**. Confirm that the original cannot be submitted as a two-column meter export. **Save trimmed CSV** produces a separate file for later use.

The converter recognizes the pipeline's feature columns. It uses `Appliances` from the clean series and `target_Wh` from the splits. Each row starts one 10-minute interval. Converting Wh to average kW multiplies by 6 and divides by 1,000. A closing timestamp includes the last interval in the API's energy integral. Unzoned research dates keep their clock labels on a fixed UTC replay timeline. Real meter exports still require explicit offsets.

| Source | Input rows | Upload timestamps | Energy (kWh) | Highest 10-minute average (kW) |
|---|---:|---:|---:|---:|
| clean.csv | 19,735 | 19,736 | 1,928.01 | 6.48 |
| train.csv | 13,713 | 13,714 | 1,357.04 | 6.48 |
| validation.csv | 2,939 | 2,940 | 270.80 | 5.22 |
| test.csv | 2,939 | 2,940 | 285.18 | 5.10 |

All four reference copies fit within 512,000 bytes at 600-second intervals. Check the API result against the sum of the source Wh column divided by 1,000. The training, validation and test splits exclude the first 144 warm-up records. The tests also distinguish file read failures, invalid UTF-8, unsupported columns and missing UCI intervals.
