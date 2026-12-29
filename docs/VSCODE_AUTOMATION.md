# Visual Studio Code Automation & 10 Integrated Terminals

Configured via `.vscode/settings.json`, `.vscode/tasks.json`, `.vscode/launch.json`, and `.vscode/extensions.json`.

- **Auto-start on Folder Open:** `SecureHeal: Start All` sets `"runOptions": { "runOn": "folderOpen" }` and `"group": { "kind": "build", "isDefault": true }` (`Ctrl+Shift+B`).
- **Ten Dedicated Terminal Groups:**
  1. `01 - SYSTEM CHECK` (`SecureHeal: System Check`)
  2. `02 - DATABASE` (`SecureHeal: Start Database`)
  3. `03 - BACKEND API` (`SecureHeal: Start Backend`, port `8000`)
  4. `04 - FRONTEND` (`SecureHeal: Start Frontend`, port `5173`, auto-opens browser)
  5. `05 - AI AGENTS` (`SecureHeal: Agent Live Logs`)
  6. `06 - DEMO APPLICATION` (`SecureHeal: Start Demo Application`, port `8080`)
  7. `07 - LIVE MONITORING` (`SecureHeal: Live Monitoring`)
  8. `08 - DIGITAL TWIN` (`SecureHeal: Digital Twin Status`)
  9. `09 - AUTOMATED TESTING` (`SecureHeal: Run Tests`)
  10. `10 - GITHUB STATUS` (`SecureHeal: GitHub Status`)
- **Debugging (`F5`):** Supports debugging FastAPI Backend, Demo Application, and Pytest via `debugpy`.
