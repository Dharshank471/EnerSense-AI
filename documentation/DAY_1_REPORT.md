# Day 1 verification

Python 3.13.3 and Node 24.8.0 on Windows. pip check passed. ML packages imported without training. One end-to-end pytest test passed twice using disposable SQLite. It checked 16 tables, foreign keys, admin setup, invalid and valid login, protected routes, building creation, invalid parent rejection, a real five-second sample, power and energy arithmetic, WebSocket data, six injected faults using controlled ticks, restore calls, viewer restrictions, logout, password change and persistence across application lifespans with a reopened connection.

TypeScript and Vite production build passed. Local start and stop scripts ran. Health, setup and project metadata responded, and Vite served the main TSX module. The proxy initially refused a request during startup. Waiting for launcher readiness fixed the check. Shutdown left zero listeners on both ports. Main database has no test credentials.

Network sandbox restrictions required approved downloads and an external build. Removing the PowerShell byte order mark fixed Vite JSON parsing. Remaining warnings concern Starlette test client HTTPX deprecation and a 664 kB minified JS bundle. No interactive browser walkthrough, fresh-machine batch installation or PostgreSQL test was performed.

## Day 2

Build a repeatable UCI ingestion and validation pipeline. Register source hashes and pipeline runs. Check time gaps, handle units, define the forecast horizon and reserve chronological validation and test periods before fitting any transformations. Evaluate simple baselines first. Keep fault evaluation separate using labelled simulations. Add browser tests, telemetry retention and authentication rate limits before wider deployment.
