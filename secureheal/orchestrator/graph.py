"""LangGraph workflow definition — central multi-agent orchestrator with durable persistence."""

from __future__ import annotations

import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Any, cast

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph
from sqlalchemy import select

import secureheal.db.session as db_session
from secureheal.config import PROJECT_ROOT, settings
from secureheal.core.events import event_bus
from secureheal.core.redaction import redact_data
from secureheal.db.models import (
    Application,
    ApprovalRequest,
    DigitalTwin,
    Evidence,
    RepairCandidate,
    RootCause,
    VerificationResult,
    WorkflowExecution,
)
from secureheal.db.repository import SecureHealRepository
from secureheal.knowledge.graph import knowledge_graph
from secureheal.knowledge.retrieval import knowledge_base
from secureheal.orchestrator.state import SecureHealState

logger = logging.getLogger("secureheal.orchestrator")


async def collect_evidence(state: SecureHealState) -> dict:
    """Phase 1: Normalize and redact evidence items."""
    logger.info("[Phase 1] Collecting evidence for incident %s", state.get("incident_id"))
    cleaned = redact_data(state.get("evidence", []))
    entry = {
        "phase": "evidence_collection",
        "agent": "orchestrator",
        "status": "COMPLETED",
        "action": f"Normalized & redacted {len(cleaned)} evidence items",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    event_bus.publish("workflow.phase", {"incident_id": state.get("incident_id"), **entry})
    return {
        "evidence": cleaned,
        "current_phase": "evidence_collection",
        "workflow_log": list(state.get("workflow_log", [])) + [entry],
    }


async def detect_threats(state: SecureHealState) -> dict:
    from secureheal.agents.threat_detection import ThreatDetectionAgent

    return await ThreatDetectionAgent().execute(state)


async def analyze_root_cause(state: SecureHealState) -> dict:
    from secureheal.agents.root_cause import RootCauseAgent

    return await RootCauseAgent().execute(state)


async def gather_context(state: SecureHealState) -> dict:
    from secureheal.agents.context_intelligence import ContextIntelligenceAgent

    return await ContextIntelligenceAgent().execute(state)


async def retrieve_knowledge(state: SecureHealState) -> dict:
    """Query RAG knowledge memory for verified patterns and past pitfalls."""
    cwe = str(
        (state.get("threat_report") or {}).get("cwe_id", state.get("incident_classification", ""))
    )
    lang = str(state.get("language", "python"))
    hits = knowledge_base.query_repair_patterns(cwe, lang, k=3)
    entry = {
        "phase": "knowledge_retrieval",
        "agent": "knowledge_memory",
        "status": "COMPLETED",
        "action": f"Retrieved {len(hits)} historical/CWE knowledge items",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return {
        "retrieved_knowledge": hits,
        "current_phase": "knowledge_retrieval",
        "workflow_log": list(state.get("workflow_log", [])) + [entry],
    }


async def generate_repairs(state: SecureHealState) -> dict:
    from secureheal.agents.repair_generation import RepairGenerationAgent

    return await RepairGenerationAgent().execute(state)


async def verify_patches(state: SecureHealState) -> dict:
    from secureheal.agents.patch_verification import PatchVerificationAgent

    return await PatchVerificationAgent().execute(state)


async def governance_review(state: SecureHealState) -> dict:
    from secureheal.agents.recovery_governance import RecoveryGovernanceAgent

    return await RecoveryGovernanceAgent().execute(state)


def should_continue_after_threats(state: SecureHealState) -> str:
    if state.get("cancelled"):
        return "end"
    if not state.get("threat_report"):
        logger.info("No threats detected or AI unavailable — ending pipeline.")
        return "end"
    return "analyze_root_cause"


def should_continue_after_repairs(state: SecureHealState) -> str:
    if state.get("cancelled"):
        return "end"
    if not state.get("candidate_patches"):
        logger.info("No candidate patches generated — ending pipeline.")
        return "end"
    return "verify_patches"


def should_continue_after_verification(state: SecureHealState) -> str:
    if state.get("cancelled"):
        return "end"
    results = state.get("verification_results", [])
    any_passed = any(
        r.get("functional_pass") and r.get("security_pass") and r.get("regression_pass")
        for r in results
    )
    if any_passed:
        return "governance_review"

    retry_count = int(state.get("retry_count", 0))
    if retry_count < settings.MAX_RETRIES:
        logger.info(
            "Verification failed — retrying repair (attempt %d/%d).",
            retry_count + 1,
            settings.MAX_RETRIES,
        )
        return "retry_repairs"
    logger.warning(
        "Verification failed after %d retries — stopping for developer investigation.",
        settings.MAX_RETRIES,
    )
    return "end"


def build_graph() -> StateGraph:
    """Construct the LangGraph StateGraph workflow."""
    graph = StateGraph(SecureHealState)

    graph.add_node("collect_evidence", collect_evidence)
    graph.add_node("detect_threats", detect_threats)
    graph.add_node("analyze_root_cause", analyze_root_cause)
    graph.add_node("gather_context", gather_context)
    graph.add_node("retrieve_knowledge", retrieve_knowledge)
    graph.add_node("generate_repairs", generate_repairs)
    graph.add_node("verify_patches", verify_patches)
    graph.add_node("governance_review", governance_review)

    graph.set_entry_point("collect_evidence")
    graph.add_edge("collect_evidence", "detect_threats")

    graph.add_conditional_edges(
        "detect_threats",
        should_continue_after_threats,
        {"analyze_root_cause": "analyze_root_cause", "end": END},
    )

    graph.add_edge("analyze_root_cause", "gather_context")
    graph.add_edge("gather_context", "retrieve_knowledge")
    graph.add_edge("retrieve_knowledge", "generate_repairs")

    graph.add_conditional_edges(
        "generate_repairs",
        should_continue_after_repairs,
        {"verify_patches": "verify_patches", "end": END},
    )

    graph.add_conditional_edges(
        "verify_patches",
        should_continue_after_verification,
        {
            "governance_review": "governance_review",
            "retry_repairs": "generate_repairs",
            "end": END,
        },
    )

    graph.add_edge("governance_review", END)
    return graph


checkpointer = MemorySaver()
workflow = build_graph().compile(checkpointer=checkpointer)


async def run_pipeline(
    incident_id: str,
    service_name: str,
    language: str,
    evidence: list[dict] | None = None,
    classification: str = "unknown",
    source_dir: str | None = None,
    application_version: str = "1.0.0",
) -> SecureHealState:
    """Run the LangGraph pipeline up to the Human Approval Gate."""
    resolved_source = source_dir or str(
        PROJECT_ROOT
        / "target_services"
        / ("java_spring_boot" if language == "java" else "python_fastapi")
    )
    initial_state: SecureHealState = {
        "incident_id": incident_id,
        "service_name": service_name,
        "language": language,  # type: ignore[typeddict-item]
        "incident_classification": classification,
        "application_version": application_version,
        "source_dir": resolved_source,
        "evidence": evidence or [],
        "threat_report": None,
        "root_cause": None,
        "context_map": None,
        "retrieved_knowledge": [],
        "repair_constraints": [],
        "candidate_patches": [],
        "verification_results": [],
        "approved_patch": None,
        "deployment_status": "pending",
        "workflow_log": [],
        "current_phase": "init",
        "error": None,
        "retry_count": 0,
        "cancelled": False,
    }
    thread_id = f"thread-{incident_id}-{uuid.uuid4().hex[:6]}"
    result: dict[str, Any] = dict(
        await workflow.ainvoke(
            initial_state,
            config={"configurable": {"thread_id": thread_id}},
        )
    )
    # Mark explicit status if verification exhausted retries or AI provider unavailable
    if result.get("error") and "No AI provider" in str(result.get("error")):
        result["deployment_status"] = "provider_unavailable"
    elif result.get("verification_results") and not result.get("approved_patch"):
        result["deployment_status"] = "developer_investigation_required"
    return cast(SecureHealState, result)  # type: ignore[return-value]


async def run_persistent_workflow(
    incident_key: str,
    actor_username: str = "system",
    actor_role: str = "Administrator",
    allow_deterministic_demo_fallback: bool = False,
) -> dict[str, Any]:
    """Execute the workflow for a DB-persisted Incident and save all tables atomically."""
    async with db_session.async_session_factory() as session:
        repo = SecureHealRepository(session)
        inc = await repo.get_incident_by_id_or_code(incident_key)
        if not inc:
            raise ValueError(f"Incident '{incident_key}' not found")

        app = await session.get(Application, inc.application_id) if inc.application_id else None
        if not app:
            app = (
                await session.execute(
                    select(Application).where(Application.name == inc.service_name)
                )
            ).scalar_one_or_none()

        source_dir = (
            app.source_path
            if app
            else str(
                PROJECT_ROOT
                / "target_services"
                / ("java_spring_boot" if inc.language == "java" else "python_fastapi")
            )
        )

        # Load DB evidence + collect source code if missing
        db_ev = list(
            (await session.execute(select(Evidence).where(Evidence.incident_id == inc.id)))
            .scalars()
            .all()
        )
        evidence_payload = [
            {
                "id": e.id,
                "source": e.source,
                "type": e.evidence_type,
                "severity": e.severity,
                "content": e.content,
            }
            for e in db_ev
        ]
        if not any(e.get("source") == "source_code" for e in evidence_payload):
            from secureheal.evidence.collector import EvidenceCollector

            src_items = EvidenceCollector().collect_from_source(source_dir)
            for item in src_items[:3]:
                created_ev = await repo.add_evidence_items(
                    inc.id,
                    [
                        {
                            "source": item.source.value,
                            "type": item.type,
                            "severity": "info",
                            "content": item.content,
                        }
                    ],
                )
                evidence_payload.append(
                    {
                        "id": created_ev[0].id,
                        "source": item.source.value,
                        "type": item.type,
                        "severity": "info",
                        "content": created_ev[0].content,
                    }
                )

        wf = WorkflowExecution(
            incident_id=inc.id,
            thread_id=f"wf-{inc.incident_code}-{uuid.uuid4().hex[:6]}",
            current_node="collect_evidence",
            status="running",
        )
        session.add(wf)
        inc.status = "investigating"
        await session.flush()

        t0 = time.perf_counter()
        ai_status = settings.ai_provider_status()

        if ai_status["available"]:
            pipeline_res = await run_pipeline(
                incident_id=inc.incident_code,
                service_name=inc.service_name,
                language=inc.language,
                evidence=evidence_payload,
                classification=inc.classification,
                source_dir=source_dir,
                application_version=inc.application_version,
            )
            result: dict[str, Any] = dict(pipeline_res)
        elif allow_deterministic_demo_fallback:
            # Explicit demonstration/offline recipe fallback (never silent when AI mode required)
            from secureheal.dashboard.offline_store import run_offline_pipeline
            from secureheal.governance.risk_engine import (
                build_xai_report,
                compute_deterministic_risk,
            )
            from secureheal.repair.ranking import evaluate_and_rank_candidates
            from secureheal.verification.runner import verification_runner

            _, off_res = run_offline_pipeline(
                incident_id=inc.incident_code,
                service_name=inc.service_name,
                language=inc.language,
                classification=inc.classification,
                evidence=evidence_payload,
            )
            # Replace heuristic verification with REAL independent verification runner!
            cands = off_res.get("candidate_patches", [])
            real_vers = []
            for idx, c in enumerate(cands):
                vr = verification_runner.verify_candidate(
                    candidate=c,
                    source_dir=source_dir,
                    target_cwe=(off_res.get("threat_report") or {}).get("cwe_id", ""),
                    language=inc.language,
                    application_name=inc.service_name,
                )
                vr["patch_index"] = idx
                real_vers.append(vr)
            ranked = evaluate_and_rank_candidates(cands, real_vers)
            best_cand = ranked[0] if ranked else None
            best_ver = real_vers[0] if real_vers else None
            risk = compute_deterministic_risk(
                candidate=best_cand or {},
                verification=best_ver,
                evidence_count=len(evidence_payload),
                root_cause_confidence=(off_res.get("root_cause") or {}).get("confidence"),
                severity=inc.severity,
            )
            xai = build_xai_report(
                incident={
                    "incident_id": inc.incident_code,
                    "service_name": inc.service_name,
                    "language": inc.language,
                    "classification": inc.classification,
                    "severity": inc.severity,
                    "application_version": inc.application_version,
                    "created_at": inc.created_at.isoformat(),
                },
                evidence=evidence_payload,
                threat_report=off_res.get("threat_report"),
                root_cause=off_res.get("root_cause"),
                candidate=best_cand,
                verification=best_ver,
                risk_assessment=risk,
            )
            off_res["candidate_patches"] = ranked
            off_res["verification_results"] = real_vers
            if best_cand and best_cand.get("eligible"):
                off_res["approved_patch"] = {
                    **best_cand,
                    "governance": {
                        "selected_patch_index": 0,
                        "risk_summary": {
                            "risk_level": risk["risk_level"].lower(),
                            "risk_score": risk["risk_score"],
                            "factors": risk["factors"],
                            "contributions": risk.get("contributions", {}),
                        },
                        "xai_report": xai,
                        "rollback_plan": {
                            "steps": [
                                "Restore pre-deployment snapshot",
                                "Verify /health and smoke tests",
                            ]
                        },
                    },
                    "status": "pending_approval",
                }
                off_res["deployment_status"] = "pending_approval"
            else:
                off_res["approved_patch"] = None
                off_res["deployment_status"] = "developer_investigation_required"
            result = dict(off_res)
        else:
            pipeline_res = await run_pipeline(
                incident_id=inc.incident_code,
                service_name=inc.service_name,
                language=inc.language,
                evidence=evidence_payload,
                classification=inc.classification,
                source_dir=source_dir,
                application_version=inc.application_version,
            )
            result = dict(pipeline_res)

        # Persist agent execution logs
        for entry in result.get("workflow_log", []):
            await repo.record_agent_execution(
                incident_id=inc.id,
                workflow_execution_id=wf.id,
                agent_name=str(entry.get("agent", "orchestrator")),
                role=str(entry.get("role", entry.get("agent", "Orchestrator"))),
                status=str(entry.get("status", "COMPLETED")),
                output_summary=entry.get("details", {}),
                decision_summary=str(entry.get("action", "")),
                evidence_refs=entry.get("evidence_refs", []),
                duration_ms=float(entry.get("duration_ms", 0.0)),
            )

        # Persist RootCause
        rca = result.get("root_cause")
        if isinstance(rca, dict) and rca.get("hypothesis"):
            session.add(
                RootCause(
                    incident_id=inc.id,
                    hypothesis=str(rca.get("hypothesis")),
                    causal_chain=rca.get("causal_chain", []),
                    affected_component=rca.get("affected_component", {}),
                    confidence=float(rca.get("confidence", 0.5)),
                    uncertainty_notes=str(rca.get("uncertainty_notes", "")),
                    evidence_ids=rca.get("supporting_evidence", []),
                    alternative_explanations=rca.get("alternative_explanations", []),
                    is_inferred=True,
                )
            )

        # Persist Candidates, DigitalTwins, VerificationResults & ApprovalRequest
        saved_cands: list[RepairCandidate] = []
        vers = result.get("verification_results", [])
        for idx, c in enumerate(result.get("candidate_patches", [])):
            cand_row = await repo.save_candidate(
                incident_id=inc.id,
                file_path=str(c.get("file_path", "app/main.py")),
                original_code=str(c.get("original_code", "")),
                patched_code=str(c.get("patched_code", "")),
                diff=str(c.get("diff", "")),
                explanation=str(c.get("explanation", "")),
                expected_outcome=str(c.get("expected_outcome", "")),
                assumptions=c.get("assumptions", []),
                constraints_satisfied=c.get("constraints_satisfied", []),
                required_tests=c.get("required_tests", []),
                model_identifier=str(c.get("model_identifier", settings.MODEL_NAME)),
                application_version=inc.application_version,
                affected_files=c.get("affected_files"),
                rank_score=float(c.get("rank_score", 0.0)),
                rank_breakdown=c.get("rank_breakdown", {}),
                eligible=bool(c.get("eligible", False)),
                status=str(c.get("status", "generated")),
            )
            saved_cands.append(cand_row)

            v = vers[idx] if idx < len(vers) else {}
            twin_id = None
            twin_info = v.get("twin")
            if isinstance(twin_info, dict) and twin_info.get("twin_code"):
                dt = DigitalTwin(
                    twin_code=twin_info["twin_code"],
                    application_id=app.id if app else None,
                    incident_id=inc.id,
                    candidate_id=cand_row.id,
                    isolation_mode=twin_info.get("isolation_mode", "isolated_test_replica"),
                    workspace_path=twin_info.get("workspace_path", ""),
                    base_version=inc.application_version,
                    candidate_version=f"{inc.application_version}-cand",
                    sync_status="verified",
                    status="cleaned_up",
                    cpu_baseline=v.get("baseline_probe", {}).get("cpu_percent"),
                    cpu_repaired=v.get("repaired_probe", {}).get("cpu_percent"),
                    memory_baseline_mb=v.get("baseline_probe", {}).get("memory_mb"),
                    memory_repaired_mb=v.get("repaired_probe", {}).get("memory_mb"),
                    latency_baseline_ms=v.get("baseline_probe", {}).get("latency_ms"),
                    latency_repaired_ms=v.get("repaired_probe", {}).get("latency_ms"),
                    resource_limits=twin_info.get("resource_limits", {}),
                )
                session.add(dt)
                await session.flush()
                twin_id = dt.id

            if v:
                session.add(
                    VerificationResult(
                        candidate_id=cand_row.id,
                        incident_id=inc.id,
                        twin_id=twin_id,
                        status=str(v.get("status", "NOT_EXECUTED")),
                        functional_pass=bool(v.get("functional_pass", False)),
                        security_pass=bool(v.get("security_pass", False)),
                        regression_pass=bool(v.get("regression_pass", False)),
                        policy_pass=bool(v.get("policy_pass", False)),
                        build_pass=bool(v.get("build_pass", False)),
                        syntax_pass=bool(v.get("syntax_pass", False)),
                        startup_pass=bool(v.get("startup_pass", False)),
                        health_pass=bool(v.get("health_pass", False)),
                        api_contract_pass=bool(v.get("api_contract_pass", False)),
                        total_tests=int(v.get("total_tests", 0)),
                        passed_tests=int(v.get("passed_tests", 0)),
                        failed_tests=int(v.get("failed_tests", 0)),
                        skipped_tests=int(v.get("skipped_tests", 0)),
                        duration_ms=float(v.get("duration_ms", 0.0)),
                        exit_status=int(v.get("exit_status", -1)),
                        environment_version=str(v.get("environment_version", "")),
                        sanitized_output=str(v.get("sanitized_output", "")),
                        error_messages=v.get("error_messages", []),
                        stage_details=v.get("stage_details", {}),
                    )
                )

        # Create ApprovalRequest for highest-ranked eligible candidate
        approved_patch = result.get("approved_patch")
        eligible_cands = [c for c in saved_cands if c.eligible]
        if eligible_cands and approved_patch:
            top_cand = eligible_cands[0]
            gov = approved_patch.get("governance", {})
            risk_sum = gov.get("risk_summary", {})
            xai = gov.get("xai_report", {})
            inc.xai_report = xai
            session.add(
                ApprovalRequest(
                    incident_id=inc.id,
                    candidate_id=top_cand.id,
                    application_version=inc.application_version,
                    candidate_hash=top_cand.code_hash,
                    risk_level=str(risk_sum.get("risk_level", "MEDIUM")).upper(),
                    risk_score=float(risk_sum.get("risk_score", 0.3)),
                    risk_factors=risk_sum.get("factors", {}),
                    xai_report=xai,
                    rollback_plan=gov.get("rollback_plan", {}),
                    status="pending",
                )
            )
            inc.status = "pending_approval"
            wf.status = "paused_for_approval"
            wf.current_node = "human_approval"
        else:
            inc.status = str(result.get("deployment_status", "developer_investigation_required"))
            wf.status = "completed_without_patch"
            wf.current_node = result.get("current_phase", "end")
            wf.completed_at = datetime.now(timezone.utc)

        wf.retry_count = int(result.get("retry_count", 0))
        wf.checkpoint_state = redact_data(result)
        wf.workflow_log = result.get("workflow_log", [])

        try:
            knowledge_graph.record_incident_trace(
                incident_id=inc.incident_code,
                service_name=inc.service_name,
                classification=inc.classification,
                evidence_items=evidence_payload,
                root_cause=rca,
                candidates=[
                    {
                        "candidate_code": c.candidate_code,
                        "file_path": c.file_path,
                        "status": c.status,
                    }
                    for c in saved_cands
                ],
            )
        except Exception:
            pass

        await repo.record_audit(
            action="workflow.executed",
            resource_type="workflow",
            resource_id=wf.id,
            actor_username=actor_username,
            actor_role=actor_role,
            incident_id=inc.id,
            details={
                "status": inc.status,
                "candidates": len(saved_cands),
                "duration_ms": round((time.perf_counter() - t0) * 1000, 2),
            },
        )
        await session.commit()
        event_bus.publish(
            "workflow.updated",
            {
                "incident_id": inc.id,
                "incident_code": inc.incident_code,
                "status": inc.status,
                "workflow_id": wf.id,
            },
        )
        return {
            "incident_id": inc.id,
            "incident_code": inc.incident_code,
            "workflow_id": wf.id,
            "status": inc.status,
            "candidates_count": len(saved_cands),
            "eligible_count": len(eligible_cands),
            "result": result,
        }
