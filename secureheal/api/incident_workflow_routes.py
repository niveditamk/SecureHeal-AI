"""Incident, evidence, AI agent, workflow, root cause, knowledge graph, RAG, and feedback routes."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.auth.dependencies import get_current_user, require_roles
from secureheal.core.events import event_bus
from secureheal.core.redaction import redact_data
from secureheal.db.models import (
    AgentExecution,
    DeveloperFeedback,
    Evidence,
    Incident,
    KnowledgeMemory,
    RootCause,
    User,
    WorkflowExecution,
)
from secureheal.db.repository import SecureHealRepository
from secureheal.db.session import get_session
from secureheal.knowledge.graph import knowledge_graph
from secureheal.knowledge.retrieval import knowledge_base
from secureheal.orchestrator.graph import run_persistent_workflow

incidents_router = APIRouter(prefix="/api/incidents", tags=["incidents"])
evidence_router = APIRouter(prefix="/api/evidence", tags=["evidence"])
agents_router = APIRouter(prefix="/api/agents", tags=["agents"])
workflows_router = APIRouter(prefix="/api/workflows", tags=["workflows"])
root_causes_router = APIRouter(prefix="/api/root-causes", tags=["root-causes"])
kg_router = APIRouter(prefix="/api/knowledge-graph", tags=["knowledge-graph"])
knowledge_router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])
feedback_router = APIRouter(prefix="/api/feedback", tags=["feedback"])


class CreateIncidentRequest(BaseModel):
    incident_code: str | None = None
    service_name: str = "python-fastapi-target"
    language: str = "python"
    classification: str = "sql_injection"
    severity: str = "high"
    title: str = ""
    description: str = ""
    evidence: list[dict[str, Any]] = Field(default_factory=list)


class RunWorkflowRequest(BaseModel):
    service_name: str | None = None
    language: str | None = None
    classification: str | None = None
    evidence: list[dict[str, Any]] = Field(default_factory=list)
    allow_deterministic_demo_fallback: bool = True


class EvidenceAddRequest(BaseModel):
    incident_id: str
    source: str = "log"
    evidence_type: str = "alert"
    severity: str = "medium"
    content: dict[str, Any]


class KnowledgeIngestRequest(BaseModel):
    title: str
    category: str = "incident_learning"
    cwe_id: str = ""
    language: str = "python"
    content: str
    is_verified_solution: bool = True
    is_rejected_solution: bool = False


class FeedbackCreateRequest(BaseModel):
    incident_id: str
    candidate_id: str | None = None
    feedback_type: str = "comment"
    comment: str = Field(min_length=2)
    rating: int | None = Field(default=None, ge=1, le=5)


def _inc_dict(i: Incident) -> dict[str, Any]:
    return {
        "id": i.id,
        "incident_id": i.incident_code,
        "incident_code": i.incident_code,
        "application_id": i.application_id,
        "service_name": i.service_name,
        "language": i.language,
        "classification": i.classification,
        "title": i.title,
        "description": i.description,
        "severity": i.severity,
        "status": i.status,
        "application_version": i.application_version,
        "xai_report": i.xai_report,
        "created_at": i.created_at.isoformat() if i.created_at else None,
        "updated_at": i.updated_at.isoformat() if i.updated_at else None,
        "resolved_at": i.resolved_at.isoformat() if i.resolved_at else None,
    }


@incidents_router.get("")
async def list_incidents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    status: str | None = None,
    severity: str | None = None,
    language: str | None = None,
    search: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows, total = await SecureHealRepository(session).list_incidents(
        page=page,
        page_size=page_size,
        status=status,
        severity=severity,
        language=language,
        search=search,
    )
    return {
        "incidents": [_inc_dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@incidents_router.post("", status_code=201)
async def create_incident(
    req: CreateIncidentRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    code = req.incident_code or f"INC-{uuid.uuid4().hex[:6].upper()}"
    if await repo.get_incident_by_id_or_code(code):
        raise HTTPException(status_code=409, detail=f"Incident {code} already exists")

    app = await repo.get_application(req.service_name)
    inc = await repo.create_incident(
        incident_code=code,
        application_id=app.id if app else None,
        service_name=req.service_name,
        language=req.language,
        classification=req.classification,
        severity=req.severity,
        title=req.title,
        description=req.description,
        application_version=app.current_version if app else "1.0.0",
    )
    if req.evidence:
        await repo.add_evidence_items(inc.id, req.evidence)
    await repo.record_audit(
        action="incident.created",
        resource_type="incident",
        resource_id=inc.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        incident_id=inc.id,
    )
    await session.commit()
    event_bus.publish("incident.created", _inc_dict(inc))
    return {"incident": _inc_dict(inc)}


@incidents_router.get("/{incident_key}")
async def get_incident_details(
    incident_key: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    inc = await repo.get_incident_by_id_or_code(incident_key)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")

    ev = list(
        (await session.execute(select(Evidence).where(Evidence.incident_id == inc.id)))
        .scalars()
        .all()
    )
    agents = list(
        (
            await session.execute(
                select(AgentExecution)
                .where(AgentExecution.incident_id == inc.id)
                .order_by(AgentExecution.started_at)
            )
        )
        .scalars()
        .all()
    )
    rcas = list(
        (await session.execute(select(RootCause).where(RootCause.incident_id == inc.id)))
        .scalars()
        .all()
    )
    wfs = list(
        (
            await session.execute(
                select(WorkflowExecution)
                .where(WorkflowExecution.incident_id == inc.id)
                .order_by(desc(WorkflowExecution.started_at))
            )
        )
        .scalars()
        .all()
    )

    return {
        **_inc_dict(inc),
        "evidence": [
            {
                "id": e.id,
                "source": e.source,
                "type": e.evidence_type,
                "severity": e.severity,
                "content": e.content,
                "redacted": e.redacted,
                "timestamp": e.timestamp.isoformat(),
            }
            for e in ev
        ],
        "agent_executions": [
            {
                "id": a.id,
                "agent_name": a.agent_name,
                "role": a.role,
                "status": a.status,
                "decision_summary": a.decision_summary,
                "duration_ms": a.duration_ms,
                "retry_count": a.retry_count,
                "evidence_refs": a.evidence_refs,
                "output_summary": a.output_summary,
                "started_at": a.started_at.isoformat(),
            }
            for a in agents
        ],
        "root_causes": [
            {
                "id": r.id,
                "hypothesis": r.hypothesis,
                "causal_chain": r.causal_chain,
                "affected_component": r.affected_component,
                "confidence": r.confidence,
                "uncertainty_notes": r.uncertainty_notes,
                "evidence_ids": r.evidence_ids,
                "alternative_explanations": r.alternative_explanations,
            }
            for r in rcas
        ],
        "workflow": {
            "id": wfs[0].id,
            "status": wfs[0].status,
            "current_node": wfs[0].current_node,
            "retry_count": wfs[0].retry_count,
            "workflow_log": wfs[0].workflow_log,
        }
        if wfs
        else None,
        "pipeline_result": wfs[0].checkpoint_state if wfs else {},
    }


@incidents_router.post("/{incident_key}/run")
async def run_incident_workflow(
    incident_key: str,
    req: RunWorkflowRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    inc = await repo.get_incident_by_id_or_code(incident_key)
    if not inc:
        app = await repo.get_application(req.service_name or "python-fastapi-target")
        inc = await repo.create_incident(
            incident_code=incident_key,
            application_id=app.id if app else None,
            service_name=req.service_name or "python-fastapi-target",
            language=req.language or "python",
            classification=req.classification or "sql_injection",
            severity="high",
            application_version=app.current_version if app else "1.0.0",
        )
    if req.evidence:
        await repo.add_evidence_items(inc.id, req.evidence)
    await session.commit()

    out = await run_persistent_workflow(
        incident_key=inc.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        allow_deterministic_demo_fallback=req.allow_deterministic_demo_fallback,
    )
    return out


@evidence_router.get("/{incident_key}")
async def get_evidence(
    incident_key: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_key)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    rows = list(
        (await session.execute(select(Evidence).where(Evidence.incident_id == inc.id)))
        .scalars()
        .all()
    )
    return {
        "items": [
            {
                "id": e.id,
                "source": e.source,
                "type": e.evidence_type,
                "severity": e.severity,
                "content": e.content,
                "redacted": e.redacted,
                "timestamp": e.timestamp.isoformat(),
            }
            for e in rows
        ]
    }


@evidence_router.post("", status_code=201)
async def add_evidence(
    req: EvidenceAddRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    inc = await repo.get_incident_by_id_or_code(req.incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    created = await repo.add_evidence_items(
        inc.id,
        [
            {
                "source": req.source,
                "type": req.evidence_type,
                "severity": req.severity,
                "content": req.content,
            }
        ],
    )
    await session.commit()
    return {"evidence_id": created[0].id, "redacted": True}


@agents_router.get("")
async def list_agent_executions(
    incident_id: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(AgentExecution).order_by(desc(AgentExecution.started_at)).limit(limit)
    if incident_id:
        inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_id)
        if inc:
            stmt = stmt.where(AgentExecution.incident_id == inc.id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "executions": [
            {
                "id": a.id,
                "incident_id": a.incident_id,
                "agent_name": a.agent_name,
                "role": a.role,
                "status": a.status,
                "decision_summary": a.decision_summary,
                "duration_ms": a.duration_ms,
                "retry_count": a.retry_count,
                "evidence_refs": a.evidence_refs,
                "output_summary": a.output_summary,
                "started_at": a.started_at.isoformat() if a.started_at else None,
            }
            for a in rows
        ]
    }


@workflows_router.get("")
async def list_workflows(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows = list(
        (
            await session.execute(
                select(WorkflowExecution).order_by(desc(WorkflowExecution.started_at)).limit(100)
            )
        )
        .scalars()
        .all()
    )
    return {
        "workflows": [
            {
                "id": w.id,
                "incident_id": w.incident_id,
                "thread_id": w.thread_id,
                "current_node": w.current_node,
                "status": w.status,
                "retry_count": w.retry_count,
                "started_at": w.started_at.isoformat() if w.started_at else None,
                "completed_at": w.completed_at.isoformat() if w.completed_at else None,
            }
            for w in rows
        ]
    }


@workflows_router.post("/{workflow_id}/cancel")
async def cancel_workflow(
    workflow_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    wf = await session.get(WorkflowExecution, workflow_id)
    if not wf:
        raise HTTPException(status_code=404, detail="Workflow not found")
    wf.status = "cancelled"
    await session.commit()
    return {"status": "cancelled", "workflow_id": workflow_id}


@root_causes_router.get("")
async def list_root_causes(
    incident_id: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(RootCause).order_by(desc(RootCause.created_at)).limit(100)
    if incident_id:
        inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_id)
        if inc:
            stmt = stmt.where(RootCause.incident_id == inc.id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "root_causes": [
            {
                "id": r.id,
                "incident_id": r.incident_id,
                "hypothesis": r.hypothesis,
                "causal_chain": r.causal_chain,
                "affected_component": r.affected_component,
                "confidence": r.confidence,
                "uncertainty_notes": r.uncertainty_notes,
                "evidence_ids": r.evidence_ids,
                "alternative_explanations": r.alternative_explanations,
                "is_inferred": r.is_inferred,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@kg_router.get("")
async def get_knowledge_graph(
    node_type: str | None = None,
    relation: str | None = None,
    origin: str | None = None,
    current_user: User = Depends(get_current_user),
):
    return knowledge_graph.export_graph(node_type=node_type, relation=relation, origin=origin)


@kg_router.post("/build")
async def rebuild_knowledge_graph(
    app_name: str = "python-fastapi-target",
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_name)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    counts = knowledge_graph.build_from_source(app.name, app.source_path)
    return {"status": "built", **counts}


@kg_router.get("/impact/{node_id:path}")
async def change_impact(node_id: str, current_user: User = Depends(get_current_user)):
    return knowledge_graph.change_impact_analysis(node_id)


@kg_router.get("/related/{incident_code}")
async def related_incidents(incident_code: str, current_user: User = Depends(get_current_user)):
    return {
        "related": knowledge_graph.discover_related_incidents(incident_code),
        "timeline": knowledge_graph.get_event_timeline(incident_code),
        "ranked_causes": knowledge_graph.rank_root_causes(incident_code),
    }


@knowledge_router.get("")
async def list_knowledge(
    query: str | None = None,
    language: str = "python",
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    if query:
        hits = knowledge_base.query_repair_patterns(query, language, k=10)
        rejected = knowledge_base.query_rejected_solutions(query, k=5)
        return {"results": hits, "rejected_references": rejected}

    rows = list(
        (
            await session.execute(
                select(KnowledgeMemory).order_by(desc(KnowledgeMemory.created_at)).limit(100)
            )
        )
        .scalars()
        .all()
    )
    return {
        "results": knowledge_base.query_repair_patterns("CWE", language, k=10),
        "db_entries": [
            {
                "id": k.id,
                "memory_key": k.memory_key,
                "category": k.category,
                "cwe_id": k.cwe_id,
                "language": k.language,
                "title": k.title,
                "content": k.content,
                "is_verified_solution": k.is_verified_solution,
                "is_rejected_solution": k.is_rejected_solution,
            }
            for k in rows
        ],
    }


@knowledge_router.post("", status_code=201)
async def ingest_knowledge(
    req: KnowledgeIngestRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    mem_key = f"MEM-{uuid.uuid4().hex[:8].upper()}"
    safe_content = redact_data(req.content)
    row = KnowledgeMemory(
        memory_key=mem_key,
        category=req.category,
        cwe_id=req.cwe_id or None,
        language=req.language,
        title=req.title,
        content=safe_content,
        redacted=True,
        is_verified_solution=req.is_verified_solution,
        is_rejected_solution=req.is_rejected_solution,
    )
    session.add(row)
    if req.is_rejected_solution:
        knowledge_base.store_rejected_solution(
            mem_key,
            safe_content,
            {"cwe_id": req.cwe_id, "language": req.language, "title": req.title},
        )
    else:
        knowledge_base.add_security_knowledge(
            [
                {
                    "id": mem_key,
                    "content": safe_content,
                    "metadata": {
                        "cwe_id": req.cwe_id,
                        "language": req.language,
                        "title": req.title,
                    },
                }
            ]
        )
    await session.commit()
    return {"id": row.id, "memory_key": mem_key}


@knowledge_router.delete("/{doc_id}")
async def delete_knowledge(
    doc_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    row = await session.get(KnowledgeMemory, doc_id)
    if row:
        knowledge_base.delete_document(row.memory_key)
        await session.delete(row)
        await session.commit()
        return {"deleted": True}
    if knowledge_base.delete_document(doc_id):
        return {"deleted": True}
    raise HTTPException(status_code=404, detail="Knowledge entry not found")


@feedback_router.get("")
async def list_feedback(
    incident_id: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(DeveloperFeedback).order_by(desc(DeveloperFeedback.created_at)).limit(100)
    if incident_id:
        inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_id)
        if inc:
            stmt = stmt.where(DeveloperFeedback.incident_id == inc.id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "feedback": [
            {
                "id": f.id,
                "incident_id": f.incident_id,
                "candidate_id": f.candidate_id,
                "username": f.username,
                "feedback_type": f.feedback_type,
                "comment": f.comment,
                "rating": f.rating,
                "created_at": f.created_at.isoformat() if f.created_at else None,
            }
            for f in rows
        ]
    }


@feedback_router.post("", status_code=201)
async def add_feedback(
    req: FeedbackCreateRequest,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    inc = await SecureHealRepository(session).get_incident_by_id_or_code(req.incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    fb = DeveloperFeedback(
        incident_id=inc.id,
        candidate_id=req.candidate_id,
        user_id=current_user.id,
        username=current_user.username,
        feedback_type=req.feedback_type,
        comment=req.comment,
        rating=req.rating,
    )
    session.add(fb)
    await session.commit()
    return {"id": fb.id, "status": "recorded"}
