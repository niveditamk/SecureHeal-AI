# Client Demonstration Guide & User Manual

## Default Local Accounts (Development Seed)
| Role | Username | Password | Permissions |
|------|----------|----------|-------------|
| Administrator | `admin` | `Admin@SecureHeal1!` | Full access, user/role management, backups |
| Developer | `developer` | `Dev@SecureHeal1!` | Register apps, trigger workflows, deploy approved patches |
| Reviewer | `reviewer` | `Reviewer@SecureHeal1!` | Approve/Reject/Request Modification/Retest |
| Researcher | `researcher` | `Research@SecureHeal1!` | Run 20-scenario experiments & exports |
| Read-only Viewer | `viewer` | `Viewer@SecureHeal1!` | View dashboards, evidence, audit logs |

## 17-Step Reproducible Client Demonstration
Run `.\scripts\CLIENT-DEMO.ps1` (or execute via VS Code task `SecureHeal: Client Demo`):
1. Verify registered healthy `python-fastapi-target` on port `8080` (`/health` returns `200 OK`, `db_connected: true`).
2. Trigger controlled synthetic failure via `POST /api/applications/{id}/fault/inject` (`db_failure`).
3. Live monitoring (`psutil` + HTTP probe) detects `HTTP 503` and automatically creates a deduplicated `INC-*` incident.
4. Inspect the 6-agent workflow live in **AI Agent Activity** (`/agents`) and Terminal `05 - AI AGENTS`.
5. Inspect causal chains, evidence references, and 12-question XAI summary in **Incident Details** and **Root Cause Analysis**.
6. View generated repair candidates and side-by-side Monaco Diff in **Repair Center** (`/repairs`).
7. Inspect 13-stage execution (`pytest` counts, exit code 0, ephemeral `/health` check) in **Verification Center** and **Digital Twin**.
8. Sign in as `reviewer` and open **Human Approval Center** (`/approvals`).
9. Test **Reject** on a candidate (verifies deployment is blocked with `403`).
10. Test **Approve & Deploy** on a verified candidate; verify patch applied in `runtime_data/demo_workspace/python_fastapi/app/main.py` and health passes.
11. Test **Test Failed-Deploy Rollback** in **Deployment Center** (`/deployments`); observe automatic snapshot restoration and `RecoveryHistory` entry.
12. Inspect **Audit Logs** (`/audit`) and **Research Analytics** (`/research`) for real DB-backed metrics and exports.
