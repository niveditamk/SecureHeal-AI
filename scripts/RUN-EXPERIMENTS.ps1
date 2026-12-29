$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
Write-Host "=== Running 20-Scenario Academic Research Experiments ===" -ForegroundColor Cyan
& $VenvPy -c "import asyncio, json; from pathlib import Path; from secureheal.db.session import init_db, async_session_factory; from secureheal.experiments.runner import experiment_engine; 
async def main():
    await init_db()
    async with async_session_factory() as s:
        res = await experiment_engine.run_experiment_suite(s, repetitions=1)
        out_dir = Path('runtime_data/exports'); out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / 'experiment_summary.json').write_text(json.dumps(res, indent=2), encoding='utf-8')
        csv_data = await experiment_engine.export_runs(s, fmt='csv')
        (out_dir / 'experiment_runs.csv').write_text(csv_data, encoding='utf-8')
        print('Experiments completed:', res['runs_created'], 'runs saved to runtime_data/exports/')
asyncio.run(main())"
