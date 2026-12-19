# Day 1
1. Empty workspace. Python 3.13.3, pip 25.0.1, Node 24.8.0, npm 11.6.0, Git 2.51.0. Project dependencies required.
2. Project folders created.
4. FastAPI entry point, configuration and schemas written. Integration checks pending.
5. Sixteen tables and demo seed added.
6. Argon2 and revocable role-based JWT sessions implemented.
7. Demo inventory and CRUD APIs implemented.
3. Installed and pinned Python dependencies.
8. Simulator, WebSocket and deterministic week.csv added.
9. Official UCI archive and raw CSV preserved. Inspection saved.
10. React pages, controls and API client written.
11. Integration test and build passed. Live proxy and launcher shutdown verified after readiness.
12. Documentation, diagrams and Windows launchers completed. See documentation/DAY_1_REPORT.md for limitations and Day 2.

## Day 2
- Verified UCI hash, completed pipeline run 1 and generated chronological splits and validation baselines.
- Added a dashboard WebSocket, aggregate power history, favicon, quiet HTTP logging and backend-first launch.
- Two tests passed, frontend built and Edge displayed 53 devices using temporary SQLite. See documentation/DAY_2_REPORT.md for open work.
- Fixed WinError 5 during repeat UCI publication. Run 3 succeeded in the original directory. Six tests passed including simulated permission failures. The exact cause of the original Windows denial is unknown.

## Data Engineering dashboard
- Added signed-in UCI reporting and administrator-only execution. Kept simulated readings separate.
- Configured pytest to collect tests under tests/ after a restricted output folder blocked discovery. Six tests passed. The frontend build passed with a bundle size warning. Starlette still warns about its HTTPX client.
- Isolated Edge check passed for execution, chart, preview, month filter and logout with copied raw data. Restart the backend to load the added routes.

## Day 3
- Trained and saved Random Forest and XGBoost. The previous interval baseline won by validation MAE. Added historical replay and model comparisons.
- Trained a separate simulated decision tree and added automatic latest-reading classification. Physical equipment validation remains open.
- Eight tests passed. Production build and isolated Edge checks passed. See documentation/DAY_3_REPORT.md.

## Day 4
- Added the XGBoost correction trained with absolute loss. Validation MAE 23.08 Wh and retrospective test MAE 23.77 Wh. Independent confirmation remains open.
- Added automatic measurement-based alerts, persistent tickets, role-checked claim and resolution, dashboard navigation and PDF/XLSX exports.
- Ten tests passed. Production build and isolated Edge workflow passed. Starlette and bundle warnings remain. See documentation/DAY_4_REPORT.md.
- Physical equipment validation remains open.

## Consolidated release
- Added five-second per-building forecasts, matched errors, separate meter CSV analysis and a Validation page. Frozen-model transfer MAE was 50.26 Wh versus 45.04 Wh for persistence. Synthetic stress accuracy was 80.38%.
- Added single-server loopback deployment, a login request limit, SQLite backup and a clean release archive. All 13 tests and the production build passed. Fresh dependency installation completed in an isolated folder. Headless Edge exercised all 12 pages at 390 px and the main desktop workflow.
- Prepared a software-only distribution with technical documentation and evaluation outputs.
- Prepared GitHub setup, dataset bootstrap checks, README screenshots and Windows CI. Academic materials and local outputs remain excluded.

## Professional UI v2 · 18 December 2026

- Preserved revision `1e7ff4d` in a local Git archive before editing the frontend. The redesign covers all 12 pages. Backend code, API contracts, persistence, datasets and trained models remain unchanged.
- Added a light industrial theme and optional charcoal theme, locally served IBM Plex Sans, grouped collapsible navigation, an accessible mobile drawer and a WebSocket connection indicator. The existing username sign-in and first administrator setup remain in place.
- Added building selection, UTC trend filters, measured and predicted kW and Wh, interval energy by equipment or location, maintenance activity, report downloads, sortable and paginated readings, and shared chart and status styles.

### Changed files

- `frontend/index.html`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/vite.config.ts`
- `frontend/src/main.tsx`, `frontend/src/style.css`
- `frontend/src/layouts/Shell.tsx`, `frontend/src/charts/Trend.tsx`, `frontend/src/components/Auth.tsx`, `frontend/src/components/Data.tsx`
- `frontend/src/pages/Dashboard.tsx`, `Engineering.tsx`, `Maintenance.tsx`, `Models.tsx` and `Research.tsx` in the same directory
- Captured the first dashboard, forecast, setup, login, mobile, dark theme, engineering and maintenance views for review.

### Verification

- Production build passed with TypeScript and Vite. The application, React and chart bundles measured 61.25, 208.95 and 436.06 kB respectively before gzip. The compiled client is ready for `serve.bat`.
- Dependency checks passed. All 15 pytest tests passed with one existing Starlette HTTPX deprecation warning. There is no separate npm test script.
- The existing Edge check verified predictions, CSV input, simulated detections, ticket ownership and resolution, PDF and Excel generation, navigation and sign-out.
- Additional headless Edge checks used temporary SQLite databases and browser profiles. Checked sign-in, administrator and viewer access, inventory forms, pipeline execution, date and month filters, live charts and tooltips, reading pagination, theme switching, keyboard menu operation and focus return. The final run recorded no browser console errors. All 12 pages fit widths of 360, 390, 820, 1366, 1440 and 1920 pixels. The 23 tested text and background combinations per theme had a minimum contrast ratio of 4.92 to 1.

### Data limits

The date filter covers up to 60 recent samples. The API supplies the latest campus forecast per building, so the browser accumulates forecast points during the current session. Exports still cover all buildings and full ticket history. The API supplies lifetime energy and registered devices. It does not supply verified daily totals, tariffs, live connection counts per device, raw detected fault IDs, official severity levels, a general activity feed or a confusion matrix. The interface uses measured values, classification labels and actual ticket and alert IDs. Browser verification used Edge on Windows, with mobile dimensions emulated.

## Campus workbench and README refresh · 19 December 2026

- Grouped the frontend into Campus, Operations, Research and Inventory. Restored the illustrated sign-in page. Added room and equipment inspection, the ticket clearance rail, keyboard navigation, data source labels and signed model comparisons against persistence.
- Added local CSV inspection, in-memory conversion and an explicit upload step. In the Edge demo, 6,048 simulated device readings became 2,016 UTC observations at 300-second intervals. The meter API returned 73.9175 kWh. The original simulator CSV retained its checksum.
- Replaced the screenshot comparisons with 11 current Edge captures. The README now links each capture to its workflow, including mobile and dark mode. Removed obsolete captures, old logs and redundant placeholders in populated frontend and documentation folders. Kept the earlier local installation and exported meter CSV out of Git.
- Verified the production build, Python dependencies, 15 Python tests and 11 meter tests. Used a disposable browser profile and temporary SQLite database for screenshots. The pipeline demonstration used a temporary copy of the UCI input.

### Remaining limitations

- Time-weighted meter resampling can reduce brief peaks. The preview shows the selected version before upload.
- The mobile screenshot uses Edge emulation. Physical device testing is still open.
- The Python suite reports a Starlette warning about the HTTPX test client. The existing tests pass.
