# Limitations

1. **Docker Daemon Dependency:** Container-level Digital Twin isolation (`docker_container`) requires Docker Desktop daemon running; when unavailable, SecureHeal-AI falls back transparently to `isolated_test_replica` process/workspace isolation.
2. **AI Provider Keys:** Real LLM reasoning across Agents 1–4 requires a valid `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or local Ollama daemon. Placeholder `.env` keys trigger explicit `UNAVAILABLE` status unless `allow_deterministic_demo_fallback` is requested for demo/test evaluation.
3. **Java Runtime Testing:** Python FastAPI target verification executes full `pytest` and live `uvicorn` `/health` probes; Java Spring Boot verification currently uses structural/static validation unless Maven/JDK is configured.
4. **Desktop Interactive Launch:** Automatic VS Code GUI window opening and live browser launch require an active Windows desktop session and one-time VS Code Workspace Trust approval for `runOn: folderOpen`.
