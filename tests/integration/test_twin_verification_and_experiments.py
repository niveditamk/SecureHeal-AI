"""Integration tests for Twin, 13-stage verifier, Knowledge Graph, RAG & experiments."""

from __future__ import annotations

from fastapi.testclient import TestClient

from secureheal.config import PROJECT_ROOT
from secureheal.db.session import reconfigure_engine
from secureheal.governance.risk_engine import build_xai_report, compute_deterministic_risk
from secureheal.knowledge.graph import KnowledgeGraphService
from secureheal.knowledge.retrieval import KnowledgeBase
from secureheal.main import app
from secureheal.repair.ranking import evaluate_and_rank_candidates
from secureheal.verification.runner import IndependentVerificationRunner


def test_independent_verification_rejects_broken_syntax_and_zero_tests(tmp_path):
    runner = IndependentVerificationRunner()
    target = str(PROJECT_ROOT / "target_services" / "python_fastapi")

    bad_patch = {
        "file_path": "app/main.py",
        "original_code": "async def health():",
        "patched_code": "def broken(:",
    }
    res = runner.verify_candidate(bad_patch, target, target_cwe="CWE-89")
    assert res["status"] == "FAILED"
    assert res["syntax_pass"] is False

    # Directory with zero tests must NEVER pass
    empty_dir = tmp_path / "no_tests_app"
    empty_dir.mkdir()
    (empty_dir / "main.py").write_text("x = 1\n", encoding="utf-8")
    res_zero = runner.verify_candidate(
        {"file_path": "main.py", "original_code": "x = 1", "patched_code": "x = 2"},
        str(empty_dir),
    )
    assert res_zero["total_tests"] == 0
    assert res_zero["status"] == "FAILED"


def test_independent_verification_passes_valid_sqli_fix_and_ranks_correctly():
    runner = IndependentVerificationRunner()
    target = str(PROJECT_ROOT / "target_services" / "python_fastapi")
    valid_patch = {
        "candidate_code": "CAND-VALID",
        "file_path": "app/main.py",
        "original_code": (
            '        sql = f"SELECT id, username, email, role FROM users '
            "WHERE {req.field} LIKE '%{req.query}%'\"\n"
            "        cursor = conn.execute(sql)"
        ),
        "patched_code": (
            '        sql = "SELECT id, username, email, role FROM users WHERE username LIKE ?"\n'
            '        cursor = conn.execute(sql, (f"%{req.query}%",))'
        ),
        "diff": "--- a/app/main.py\n+++ b/app/main.py\n-bad\n+good",
    }
    ver = runner.verify_candidate(valid_patch, target, target_cwe="CWE-89")
    assert ver["status"] == "PASSED", ver
    assert ver["total_tests"] >= 3
    assert ver["passed_tests"] == ver["total_tests"]
    assert ver["health_pass"] is True

    ranked = evaluate_and_rank_candidates([valid_patch], [ver])
    assert ranked[0]["eligible"] is True
    assert ranked[0]["rank_score"] > 70.0


def test_knowledge_graph_observed_vs_ai_inferred_separation(tmp_path):
    kg = KnowledgeGraphService(storage_path=tmp_path / "kg.json")
    stats = kg.build_from_source(
        "python-fastapi-target", str(PROJECT_ROOT / "target_services" / "python_fastapi")
    )
    assert stats["nodes"] > 0

    kg.record_incident_trace(
        incident_id="INC-KG-1",
        service_name="python-fastapi-target",
        classification="sql_injection",
        evidence_items=[{"source": "log", "type": "sql_error"}],
        root_cause={
            "hypothesis": "Unparameterized SQL",
            "confidence": 0.9,
            "affected_component": {"file": "app/main.py"},
        },
    )
    exported = kg.export_graph()
    assert exported["stats"]["observed_edges"] > 0
    assert exported["stats"]["ai_inferred_edges"] > 0
    assert kg.rank_root_causes("INC-KG-1")[0]["origin"] == "ai_inferred"


def test_rag_workflow_5_repeated_incident_retrieval_and_deletion():
    kb = KnowledgeBase()
    res = kb.add_security_knowledge(
        [
            {
                "id": "inc-hist-1",
                "content": (
                    "Verified CWE-89 fix using sqlite3 parameterized '?' placeholder "
                    "in search_users"
                ),
                "metadata": {"cwe_id": "CWE-89"},
            }
        ]
    )
    assert res["added"] == 1
    # Duplicate prevention
    dup = kb.add_security_knowledge(
        [
            {
                "id": "inc-hist-1-dup",
                "content": (
                    "Verified CWE-89 fix using sqlite3 parameterized '?' placeholder "
                    "in search_users"
                ),
                "metadata": {"cwe_id": "CWE-89"},
            }
        ]
    )
    assert dup["skipped_duplicates"] == 1
    hits = kb.query_repair_patterns("CWE-89", "python", k=3)
    assert len(hits) >= 1
    assert hits[0]["metadata"]["reference_only"] is True
    assert kb.delete_document("inc-hist-1") is True


def test_risk_engine_and_12_question_xai_report():
    ver = {"status": "PASSED", "total_tests": 3, "passed_tests": 3, "security_pass": True}
    risk = compute_deterministic_risk(
        candidate={"file_path": "app/main.py", "affected_files": ["app/main.py"]},
        verification=ver,
        evidence_count=3,
        root_cause_confidence=0.9,
        severity="high",
    )
    assert risk["risk_level"] in ("LOW", "MEDIUM")
    xai = build_xai_report(
        incident={
            "incident_id": "INC-1",
            "service_name": "demo",
            "language": "python",
            "classification": "CWE-89",
            "severity": "high",
        },
        evidence=[{"source": "log", "type": "sql_error", "severity": "high"}],
        threat_report={"threat_type": "SQL Injection", "cwe_id": "CWE-89"},
        root_cause={
            "hypothesis": "f-string SQL",
            "alternative_explanations": ["missing validation"],
        },
        candidate={
            "candidate_code": "CAND-1",
            "file_path": "app/main.py",
            "explanation": "parameterized query",
            "eligible": True,
            "rank_score": 92.0,
        },
        verification=ver,
        risk_assessment=risk,
    )
    for key in (
        "what_happened",
        "when_it_happened",
        "affected_application",
        "likely_root_cause",
        "tests_executed",
        "recommended_developer_action",
    ):
        assert key in xai


def test_research_experiments_20_scenarios_and_exports(tmp_path):
    db_file = tmp_path / "exp.db"
    reconfigure_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}")
    with TestClient(app) as client:
        token = client.post(
            "/api/auth/login", json={"username": "researcher", "password": "Research@SecureHeal1!"}
        ).json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        scenarios = client.get("/api/experiments/scenarios", headers=headers).json()["scenarios"]
        assert len(scenarios) == 20

        run = client.post(
            "/api/experiments/run",
            json={
                "scenario_ids": ["SCN-11", "SCN-13", "SCN-15", "SCN-17", "SCN-20"],
                "baselines": ["baseline_a", "proposed"],
                "repetitions": 1,
            },
            headers=headers,
        )
        assert run.status_code == 200, run.text
        data = run.json()
        assert (
            data["baselines"]["baseline_a"]["metrics"]["detection_precision"]["status"]
            == "NOT MEASURED"
        )
        assert (
            data["baselines"]["proposed"]["metrics"]["detection_precision"]["status"] == "MEASURED"
        )

        csv_resp = client.get("/api/experiments/export?fmt=csv", headers=headers)
        assert csv_resp.status_code == 200
        assert "SCN-20" in csv_resp.text
