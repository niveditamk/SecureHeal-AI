# Digital Twin & Isolated Replica Architecture

`secureheal/twin/manager.py` manages isolated replica environments so untrusted AI-generated patches are **never** tested on the running host application or writable original source directory.

## Isolation Modes
- **Docker Container Mode (`docker_container`):** Activated when `docker info` confirms the Docker Desktop daemon is running.
- **Isolated Test Replica Mode (`isolated_test_replica`):** Activated automatically when Docker daemon is stopped (as documented accurately in the UI and verification metadata). Copies source files into `runtime_data/twins/TWIN-XXXXXXXX/` while excluding `.env*`, `*.key`, `*.pem`, `*.db`, `.git`, `.venv`, and `node_modules`.

## Baseline vs. Repaired Telemetry
1. Boots the baseline replica via `uvicorn` on an ephemeral `127.0.0.1` loopback port with a synthetic SQLite fixture (`replica_synthetic.db`).
2. Measures baseline CPU%, RSS memory (MB), and `/health` response latency (ms) via `psutil` + `httpx`.
3. Applies candidate snippet inside the isolated replica only (rejecting any path traversal outside the replica root).
4. Runs `compileall`, real `pytest`, and post-patch ephemeral `uvicorn` `/health` probes, comparing baseline vs repaired resource usage.
5. Automatically terminates child processes and removes temporary replica directories on completion.
