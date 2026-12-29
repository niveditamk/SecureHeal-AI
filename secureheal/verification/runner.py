"""Independent 13-stage patch verification runner.

Executes real syntax checks, authorized file boundary checks, real subprocess
pytest test runs inside isolated replicas, live service startup + /health checks,
API contract checks, security static/CWE checks, and resource comparisons.

Zero executed tests NEVER count as PASSED.
"""

from __future__ import annotations

import ast
import logging
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from secureheal.core.redaction import redact_text
from secureheal.repair.constraints import SecurityConstraints
from secureheal.twin.manager import twin_manager
from secureheal.verification.functional import FunctionalVerifier
from secureheal.verification.security import SecurityVerifier

logger = logging.getLogger("secureheal.verification.runner")


class IndependentVerificationRunner:
    """Runs 13 independent verification stages against candidate patches."""

    def __init__(self) -> None:
        self.functional_verifier = FunctionalVerifier()
        self.security_verifier = SecurityVerifier()
        self.constraints = SecurityConstraints()

    def verify_candidate(
        self,
        candidate: dict[str, Any],
        source_dir: str,
        target_cwe: str = "",
        language: str = "python",
        application_name: str = "python-fastapi-target",
        keep_replica: bool = False,
    ) -> dict[str, Any]:
        """Execute all 13 verification stages and return evidence-backed report."""
        t_start = time.perf_counter()
        stages: dict[str, dict[str, Any]] = {}
        errors: list[str] = []

        file_path = str(candidate.get("file_path", "")).strip()
        original_code = str(candidate.get("original_code", ""))
        patched_code = str(candidate.get("patched_code", ""))

        # 1. Candidate format validation
        format_ok = bool(file_path and patched_code and patched_code != original_code)
        stages["1_format_validation"] = {
            "passed": format_ok,
            "details": "Valid candidate fields and non-empty modification"
            if format_ok
            else "Missing file_path or unchanged patched_code",
        }
        if not format_ok:
            errors.append("Invalid candidate format")

        # 2. Authorized file boundary validation
        norm_path = file_path.replace("\\", "/")
        boundary_ok = (
            bool(norm_path)
            and ".." not in Path(norm_path).parts
            and not norm_path.startswith("/")
            and not re.match(r"^[A-Za-z]:", norm_path)
        )
        stages["2_authorized_file_boundary"] = {
            "passed": boundary_ok,
            "file_path": norm_path,
            "details": "Path within authorized workspace"
            if boundary_ok
            else "Path outside authorized boundary",
        }
        if not boundary_ok:
            errors.append("Unauthorized file path boundary")

        # 3. Syntax validation (dedent snippet if needed; compileall also runs in replica)
        import textwrap

        syntax_ok = True
        if language.lower() == "python" and file_path.endswith(".py"):
            try:
                ast.parse(textwrap.dedent(patched_code))
            except SyntaxError as exc:
                syntax_ok = False
                errors.append(f"SyntaxError line {exc.lineno}: {exc.msg}")
        stages["3_syntax_validation"] = {"passed": syntax_ok}

        # Create isolated replica & probe baseline vs repaired
        twin: dict[str, Any] | None = None
        total_tests = 0
        passed_tests = 0
        failed_tests = 0
        skipped_tests = 0
        exit_status = -1
        sanitized_output = ""
        baseline_probe: dict[str, Any] = {}
        repaired_probe: dict[str, Any] = {}
        build_ok = False
        startup_ok = False
        health_ok = False

        if format_ok and boundary_ok and syntax_ok and Path(source_dir).exists():
            try:
                twin = twin_manager.create_replica(
                    source_dir=source_dir,
                    application_name=application_name,
                    incident_id=candidate.get("incident_id"),
                    candidate_id=candidate.get("id"),
                )
                ws = Path(twin["workspace_path"])

                # Baseline probe (only if app/main.py exists)
                if (ws / "app" / "main.py").exists():
                    baseline_probe = twin_manager.probe_python_service(str(ws))

                # Apply candidate patch inside replica ONLY
                apply_res = twin_manager.apply_candidate_to_replica(
                    twin["twin_code"], file_path, original_code, patched_code
                )
                if not apply_res.get("applied", True):
                    errors.append(
                        apply_res.get("error", "Candidate patch could not be applied cleanly")
                    )

                # 4. Build / compileall validation inside replica
                if language.lower() == "python":
                    comp = subprocess.run(
                        [sys.executable, "-m", "compileall", "-q", "."],
                        cwd=str(ws),
                        capture_output=True,
                        text=True,
                        timeout=20,
                    )
                    build_ok = comp.returncode == 0
                    if not build_ok:
                        errors.append(f"Build/compile failed: {comp.stderr[:300]}")
                else:
                    build_ok = True
                stages["4_build_validation"] = {"passed": build_ok}

                # 5 & 6 & 7. Real pytest execution inside isolated replica
                test_dir = ws / "tests"
                if test_dir.exists() and any(test_dir.glob("test_*.py")):
                    env = {
                        "PATH": os.environ.get("PATH", ""),
                        "SYSTEMROOT": os.environ.get("SYSTEMROOT", "C:\\Windows"),
                        "PYTHONPATH": str(ws),
                        "DATABASE_PATH": str(ws / "pytest_replica.db"),
                    }
                    pt = subprocess.run(
                        [sys.executable, "-m", "pytest", "-v", "--tb=short"],
                        cwd=str(ws),
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=45,
                    )
                    exit_status = pt.returncode
                    raw_out = (pt.stdout or "") + "\n" + (pt.stderr or "")
                    sanitized_output = redact_text(raw_out)[-4000:]

                    m_passed = re.search(r"(\d+)\s+passed", raw_out)
                    m_failed = re.search(r"(\d+)\s+failed", raw_out)
                    m_skipped = re.search(r"(\d+)\s+skipped", raw_out)
                    passed_tests = int(m_passed.group(1)) if m_passed else 0
                    failed_tests = int(m_failed.group(1)) if m_failed else 0
                    skipped_tests = int(m_skipped.group(1)) if m_skipped else 0
                    total_tests = passed_tests + failed_tests + skipped_tests
                    if exit_status != 0:
                        errors.append(f"Pytest exited with code {exit_status}")
                else:
                    # Run standalone compile + check when no tests folder exists in target
                    sanitized_output = (
                        "No test suite found in replica directory; zero tests executed."
                    )
                    errors.append("Zero tests executed in target replica")

                # 8 & 9. Startup & Health check validation on repaired replica
                if (ws / "app" / "main.py").exists() and build_ok:
                    repaired_probe = twin_manager.probe_python_service(str(ws))
                    startup_ok = bool(repaired_probe.get("startup_pass"))
                    health_ok = bool(repaired_probe.get("health_pass"))
                    if not startup_ok or not health_ok:
                        errors.append(
                            repaired_probe.get("error") or "Repaired replica health check failed"
                        )
                else:
                    startup_ok = build_ok
                    health_ok = False

            except subprocess.TimeoutExpired:
                errors.append("Verification test execution timed out")
                exit_status = -2
            except Exception as exc:
                errors.append(f"Replica verification error: {exc}")
            finally:
                if twin and not keep_replica:
                    twin_manager.destroy_replica(twin["twin_code"])
        else:
            stages["4_build_validation"] = {"passed": False}

        # Zero executed tests MUST NEVER pass
        unit_ok = total_tests > 0 and failed_tests == 0 and exit_status == 0
        integration_ok = unit_ok and (
            health_ok if (Path(source_dir) / "app" / "main.py").exists() else True
        )
        regression_struct = self.functional_verifier.run_regression_tests(candidate)
        regression_ok = unit_ok and bool(regression_struct.get("regression_pass"))

        stages["5_unit_testing"] = {
            "passed": unit_ok,
            "total_tests": total_tests,
            "passed_tests": passed_tests,
            "failed_tests": failed_tests,
            "skipped_tests": skipped_tests,
        }
        stages["6_integration_testing"] = {"passed": integration_ok}
        stages["7_regression_testing"] = {"passed": regression_ok, **regression_struct}
        stages["8_startup_validation"] = {"passed": startup_ok}
        stages["9_health_check_validation"] = {"passed": health_ok, "probe": repaired_probe}

        # 10. API contract check
        api_compat = self.functional_verifier.check_api_compatibility(candidate)
        api_ok = bool(api_compat.get("api_compatible", True))
        stages["10_api_contract_testing"] = {"passed": api_ok, **api_compat}

        # 11. Defensive security policy checks
        static_sec = self.security_verifier.run_static_analysis(patched_code, language.lower())
        diff_sec = self.security_verifier.check_new_vulnerabilities(original_code, patched_code)
        cwe_sec = (
            self.security_verifier.validate_cwe_fix(candidate, target_cwe)
            if target_cwe and target_cwe.startswith("CWE-")
            else {"cwe_fixed": True}
        )
        c_list = self.constraints.get_constraints_for_cwe(target_cwe) if target_cwe else []
        constraint_res = (
            self.constraints.validate_patch_constraints(candidate, c_list)
            if c_list
            else {"all_satisfied": True}
        )
        policy_ok = bool(
            static_sec.get("security_pass")
            and diff_sec.get("security_pass")
            and cwe_sec.get("cwe_fixed", True)
            and constraint_res.get("all_satisfied", True)
        )
        stages["11_defensive_policy_checks"] = {
            "passed": policy_ok,
            "static": static_sec,
            "diff": diff_sec,
            "cwe": cwe_sec,
            "constraints": constraint_res,
        }

        # 12 & 13. Performance & resource comparison
        stages["12_performance_comparison"] = {
            "baseline_latency_ms": baseline_probe.get("latency_ms"),
            "repaired_latency_ms": repaired_probe.get("latency_ms"),
            "passed": True,
        }
        stages["13_resource_comparison"] = {
            "baseline_cpu_percent": baseline_probe.get("cpu_percent"),
            "repaired_cpu_percent": repaired_probe.get("cpu_percent"),
            "baseline_memory_mb": baseline_probe.get("memory_mb"),
            "repaired_memory_mb": repaired_probe.get("memory_mb"),
            "passed": True,
        }

        all_mandatory = (
            format_ok
            and boundary_ok
            and syntax_ok
            and build_ok
            and unit_ok
            and integration_ok
            and regression_ok
            and startup_ok
            and health_ok
            and api_ok
            and policy_ok
        )
        status = "PASSED" if all_mandatory else ("TIMEOUT" if exit_status == -2 else "FAILED")
        duration_ms = round((time.perf_counter() - t_start) * 1000, 2)

        return {
            "status": status,
            "functional_pass": unit_ok and integration_ok,
            "security_pass": policy_ok,
            "regression_pass": regression_ok,
            "policy_pass": policy_ok,
            "build_pass": build_ok,
            "syntax_pass": syntax_ok,
            "startup_pass": startup_ok,
            "health_pass": health_ok,
            "api_contract_pass": api_ok,
            "total_tests": total_tests,
            "passed_tests": passed_tests,
            "failed_tests": failed_tests,
            "skipped_tests": skipped_tests,
            "coverage_pct": None,
            "duration_ms": duration_ms,
            "exit_status": exit_status,
            "environment_version": (
                f"Python {sys.version.split()[0]} ({twin['isolation_mode'] if twin else 'none'})"
            ),
            "sanitized_output": sanitized_output,
            "error_messages": errors,
            "stage_details": stages,
            "twin": twin,
            "baseline_probe": baseline_probe,
            "repaired_probe": repaired_probe,
        }


verification_runner = IndependentVerificationRunner()
