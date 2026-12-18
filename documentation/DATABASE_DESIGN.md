# SQLite design

database/energy.db persists between launches. SQLAlchemy enables foreign keys on each SQLite connection. Indexed foreign keys and timestamps support joins and time filtering. Names are unique within each parent. One sensor belongs to each device and each reading has an interval energy record. Historical references prevent destructive deletes. The dashboard sums only the energy table.

```mermaid
erDiagram
 buildings ||--o{ floors : contains
 floors ||--o{ rooms : contains
 rooms ||--o{ devices : houses
 devices ||--|| sensors : has
 sensors ||--o{ sensor_readings : produces
 buildings ||--o{ sensor_readings : location
 rooms ||--o{ sensor_readings : location
 devices ||--o{ sensor_readings : source
 sensor_readings ||--|| energy_consumption : records
 devices ||--o{ faults : experiences
 faults ||--o{ alerts : triggers
 alerts ||--o{ maintenance_tickets : generates
 users o|--o{ maintenance_tickets : handles
 users o|--o{ activity_logs : performs
 datasets ||--o{ pipeline_runs : feeds
 pipeline_runs ||--o{ predictions : produces
 buildings ||--o{ predictions : receives
 pipeline_runs ||--o{ model_metrics : evaluates
```

The ticket table stores a claim owner and workflow status. Model-generated fault kinds begin with the reserved prefix Detected: and have a separate lifecycle from simulator commands. Only new detected episodes receive a ticket. Earlier injection logs remain intact. Historical residential scores are file-backed. Live campus forecasts populate predictions and matched absolute errors populate model_metrics. An independent simulated dataset identifies these runs. For PostgreSQL install a compatible driver, set DATABASE_URL, migrate schema and data, reset sequences after explicit ID imports and test constraints. Startup creates missing tables only. It does not migrate existing data.
