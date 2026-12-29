"""Typed shared state for the LangGraph multi-agent orchestrator."""

from __future__ import annotations

from typing import Literal, TypedDict


class SecureHealState(TypedDict, total=False):
    """Shared state passed through the LangGraph pipeline.

    Each agent reads and updates the fields relevant to its role.
    """

    # --- Incident Identity ---
    incident_id: str
    service_name: str
    language: Literal["java", "python"]
    incident_classification: str
    application_version: str
    source_dir: str

    # --- Evidence Layer ---
    evidence: list[dict]

    # --- Agent 1 output ---
    threat_report: dict | None

    # --- Agent 2 output ---
    root_cause: dict | None

    # --- Agent 3 output + RAG ---
    context_map: dict | None
    retrieved_knowledge: list[dict]

    # --- Agent 4 inputs/outputs ---
    repair_constraints: list[str]
    candidate_patches: list[dict]

    # --- Agent 5 + Digital Twin output ---
    verification_results: list[dict]

    # --- Agent 6 + Governance output ---
    approved_patch: dict | None
    deployment_status: str  # pending | pending_approval | approved | deployed | rolled_back | rejected | developer_investigation_required | provider_unavailable
    human_decision: dict | None

    # --- Orchestrator bookkeeping ---
    workflow_log: list[dict]
    current_phase: str
    error: str | None
    retry_count: int
    cancelled: bool
