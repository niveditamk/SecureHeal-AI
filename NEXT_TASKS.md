# SecureHeal-AI — Next Tasks (Optional User Environment Actions)

All implementation, integration, automated verification, documentation, and source packaging tasks are complete. Optional runtime actions on your Windows 11 laptop:

1. **Trust Workspace in VS Code:** On first open, click **Yes, I trust the authors** and allow automatic folder-open tasks so all 10 integrated terminals launch automatically.
2. **Optional Live LLM Keys:** Set a valid `GOOGLE_API_KEY` or `OPENAI_API_KEY` in `.env` (or run Ollama locally with `MODEL_NAME=ollama/qwen2.5-coder:7b`) to run live external LLM inference instead of deterministic demo mode.
3. **Optional Docker Desktop:** Start Docker Desktop if you want container-based Digital Twin isolation (`docker_container`) in addition to the active `isolated_test_replica` mode.
4. **Run Client Demo:** Execute `.\scripts\CLIENT-DEMO.ps1` or VS Code task `SecureHeal: Client Demo` to walk through the 17-step live demonstration.
