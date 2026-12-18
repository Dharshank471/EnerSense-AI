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
