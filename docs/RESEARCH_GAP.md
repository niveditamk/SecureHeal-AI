# Research Gap Analysis

1. **Lack of Independent Verification in LLM APR:** Many academic and prototype frameworks prompt a second LLM to "review" a patch rather than compiling and running real regression suites inside an isolated replica.
2. **Conflation of Correlation and Causation:** Knowledge graphs frequently treat co-occurring logs and LLM guesses as proven causal edges. SecureHeal-AI isolates `observed` structural/telemetry facts from `ai_inferred` hypotheses.
3. **Absent Human-Approval Binding:** Standard CI/CD bots rarely bind reviewer sign-off cryptographically to the exact candidate hash and target application version.
4. **Simulated Rollback in Prototypes:** Research prototypes commonly return mocked rollback status instead of restoring file snapshots and running post-rollback `/health` and smoke tests.
5. **Lack of Reproducible Ablation & Baseline Harnesses:** Few multi-agent security frameworks evaluate both operational faults and CWE flaws across 20 controlled scenarios with explicit `NOT MEASURED` handling for uncollected manual baselines.
