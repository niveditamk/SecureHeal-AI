# API Documentation

Interactive OpenAPI / Swagger UI is served at `http://127.0.0.1:8000/docs` and ReDoc at `http://127.0.0.1:8000/redoc`.

## System & Observability Endpoints
- `GET /health` — Liveness probe
- `GET /ready` — Readiness probe (DB connectivity, sanitized AI provider status, safety flags)
- `GET /metrics` — Prometheus metrics exposition

## All 26 Authenticated `/api/*` Endpoint Groups (59 Routes)
- `/api/auth`: `POST /login`, `POST /register`, `POST /logout`, `GET /me`, `POST /change-password`, `POST /recover`, `POST /reset-password`
- `/api/users`: `GET`, `POST`, `PATCH /{user_id}`, `DELETE /{user_id}` (Admin RBAC)
- `/api/applications`: `GET`, `POST`, `GET /{app_id}`, `POST /{app_id}/monitoring/start|stop`, `POST /{app_id}/fault/inject|clear`
- `/api/monitoring`: `GET /metrics`, `POST /probe/{app_id}`, `GET /logs`
- `/api/incidents`: `GET` (paginated/filtered/searchable), `POST`, `GET /{incident_key}`, `POST /{incident_key}/run`
- `/api/evidence`: `GET /{incident_key}`, `POST`
- `/api/agents`: `GET`
- `/api/workflows`: `GET`, `POST /{workflow_id}/cancel`
- `/api/root-causes`: `GET`
- `/api/knowledge-graph`: `GET`, `POST /build`, `GET /impact/{node_id}`, `GET /related/{incident_code}`
- `/api/knowledge`: `GET`, `POST`, `DELETE /{doc_id}`
- `/api/repairs` & `/api/candidates`: `GET`, `GET /compare/{incident_key}`
- `/api/digital-twins`: `GET`
- `/api/verification`: `GET`, `POST /{candidate_id}/run`
- `/api/approvals`: `GET`, `POST /{approval_request_id}/decide` (Reviewer/Admin RBAC; binds to authenticated JWT identity)
- `/api/deployments`: `GET`, `POST`
- `/api/rollback`: `GET`, `POST /execute`
- `/api/recovery`: `GET`
- `/api/feedback`: `GET`, `POST`
- `/api/metrics`: `GET`
- `/api/experiments`: `GET /scenarios`, `POST /run`, `GET /export?fmt=csv|json`
- `/api/notifications`: `GET`, `POST /{notif_id}/read`
- `/api/audit`: `GET`, `GET /{incident_id}`
- `/api/settings`: `GET`, `POST /models`, `POST /backup`
- `/api/events`: `GET` (SSE stream supporting `Last-Event-ID`), `GET /recent`
