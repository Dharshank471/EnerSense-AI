# Local architecture

```mermaid
flowchart LR
 Browser -->|HTTP 5173| Vite
 Vite -->|API proxy 8000| FastAPI
 FastAPI --> Auth[JWT and Argon2]
 FastAPI --> ORM[SQLAlchemy]
 FastAPI --> Simulator
 Simulator -->|5 second samples| ORM
 ORM --> SQLite
 FastAPI -->|WebSocket| Clients
 UCI --> Raw[Original archive and CSV]
 Raw --> Inspection
 Generator --> Week[Separate simulated CSV]
```

The browser stores the four-hour token in session storage and uses /api/v1/dashboard/live for changed snapshots every five seconds. HTTP refresh runs on focus, local changes and socket disconnect. For a separate push client connect to ws://127.0.0.1:8000/api/v1/ws and send the token as the first text message. HTTP requests use Bearer tokens. The simulator uses one background thread. It measures elapsed seconds with a monotonic clock and stores UTC time. Schedules use Indian local time, weekdays from 08:00 to 18:00, with continuous server and security coverage. Power in kW equals volts times amps times power factor divided by 1000. Interval energy equals kW times seconds divided by 3600.

Injected faults persist until restored or replaced. Nighttime usage forces a device on immediately for testing even in daylight. Offline rows are zero-power status markers. Stuck sensors repeat the previous measurements. These are labelled scenarios, not learned detections.

Each simulator tick also evaluates the trained decision tree on the current and prior measurements. A new detection writes a fault, alert and open ticket in the same transaction as the measurement. Detector-generated rows are excluded from the simulator input. A new classification closes the preceding signal. Human ticket resolution is independent. The dashboard counts active detected signals. Earlier Day 3 notes describe the prototype before incident storage was added.

## Current release

The compiled server in backend/app/deploy.py mounts the client under /app and serves hashed assets on the same origin. /api/v1/ml/campus and the dashboard socket expose the latest five-second simulated forecast per building. Each tick stores a separate simulated pipeline run and predicted energy. A later observation within the matching window records the forecast error. The validation API checks that the scored model artifact has not changed. Meter analysis is request-local and has no training or operational database write path.
