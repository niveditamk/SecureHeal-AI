"""SecureHeal-AI — Streamlit Dashboard.

Provides the human-in-the-loop approval interface, incident visualization,
and evaluation metrics. Supports both live FastAPI backend mode and standalone
offline local mode.
"""

from __future__ import annotations

import json
import os
from typing import Any

import httpx
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from secureheal.dashboard.offline_store import (
    compute_offline_metrics,
    create_initial_offline_state,
    run_offline_pipeline,
    submit_offline_decision,
)

# --- Page Configuration ---
st.set_page_config(
    page_title="SecureHeal-AI Dashboard",
    page_icon="🛡️",
    layout="wide",
    initial_sidebar_state="expanded",
)

# --- Configuration ---
API_URL = os.getenv("SECUREHEAL_API_URL", "http://localhost:8000")

_DEMO_SCENARIOS: dict[str, dict[str, str]] = {
    "SQL Injection (Python FastAPI)": {
        "incident_id": "demo-001",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "sql_injection",
    },
    "XSS (Java Spring Boot)": {
        "incident_id": "demo-002",
        "service_name": "java-spring-target",
        "language": "java",
        "classification": "xss",
    },
    "Missing Authorization (Python FastAPI)": {
        "incident_id": "demo-003",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "missing_auth",
    },
    "SSRF (Python FastAPI)": {
        "incident_id": "demo-004",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "ssrf",
    },
    "Path Traversal (Python FastAPI)": {
        "incident_id": "demo-005",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "path_traversal",
    },
    "OS Command Injection (Python FastAPI)": {
        "incident_id": "demo-006",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "command_injection",
    },
    "Insecure Deserialization (Python FastAPI)": {
        "incident_id": "demo-007",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "insecure_deserialization",
    },
    "Hardcoded Credentials (Python FastAPI)": {
        "incident_id": "demo-008",
        "service_name": "python-fastapi-target",
        "language": "python",
        "classification": "hardcoded_credentials",
    },
}


def init_offline_state() -> None:
    """Initialize session state for offline mode."""
    if "offline_incidents" not in st.session_state or "offline_results" not in st.session_state:
        incidents, results = create_initial_offline_state()
        st.session_state.offline_incidents = incidents
        st.session_state.offline_results = results
    if "selected_incident_id" not in st.session_state:
        st.session_state.selected_incident_id = "INC-001"


def api_get(path: str, timeout: float = 5.0) -> dict | list | None:
    """Make a GET request to the SecureHeal-AI backend."""
    try:
        resp = httpx.get(f"{API_URL}{path}", timeout=timeout)
        resp.raise_for_status()
        return resp.json()
    except Exception:
        return None


def api_post(path: str, data: dict) -> dict | None:
    """Make a POST request to the SecureHeal-AI backend."""
    try:
        resp = httpx.post(f"{API_URL}{path}", json=data, timeout=60)
        resp.raise_for_status()
        return resp.json()
    except Exception as e:
        st.error(f"API error: {e}")
        return None


def get_incidents_list(is_online: bool) -> list[dict]:
    """Return incidents from the live backend or offline session store."""
    if is_online:
        data = api_get("/api/incidents")
        return data.get("incidents", []) if isinstance(data, dict) else []
    return list(st.session_state.offline_incidents.values())


def get_incident_detail(incident_id: str, is_online: bool) -> dict | None:
    """Return full incident payload including pipeline_result."""
    if is_online:
        data = api_get(f"/api/incidents/{incident_id}")
        return data if isinstance(data, dict) else None
    inc = st.session_state.offline_incidents.get(incident_id)
    res = st.session_state.offline_results.get(incident_id)
    if inc and res:
        return {**inc, "pipeline_result": res}
    return None


def get_audit_trail(incident_id: str, is_online: bool) -> dict | None:
    """Return audit trail payload for an incident."""
    if is_online:
        data = api_get(f"/api/audit/{incident_id}")
        return data if isinstance(data, dict) else None
    res = st.session_state.offline_results.get(incident_id)
    if not res:
        return None
    logs = res.get("workflow_log", [])
    return {
        "incident_id": incident_id,
        "workflow_log": logs,
        "phases_completed": [log.get("phase") for log in logs],
    }


def select_incident_id(key: str, incidents: list[dict], is_online: bool) -> str:
    """Render an incident selector backed by known IDs (or text input when empty)."""
    ids = [i.get("incident_id", "") for i in incidents if i.get("incident_id")]
    if ids:
        current = st.session_state.get("selected_incident_id", ids[0])
        default_idx = ids.index(current) if current in ids else 0
        chosen = st.selectbox("Select Incident ID", ids, index=default_idx, key=key)
        st.session_state.selected_incident_id = chosen
        return chosen
    fallback = "demo-001" if is_online else "INC-001"
    return st.text_input("Enter Incident ID", value=fallback, key=key)


init_offline_state()

# --- Sidebar ---
st.sidebar.title("🛡️ SecureHeal-AI")
st.sidebar.markdown("---")

# System status
st.sidebar.subheader("System Status")
health = api_get("/health", timeout=1.5)
is_online = isinstance(health, dict)
if isinstance(health, dict):
    st.sidebar.success(f"Backend: Online (v{health.get('version', '?')})")
else:
    st.sidebar.warning("Backend: Offline — Local Mode Active")
    st.sidebar.caption("Running full investigation, verification, and approval workflows locally.")

st.sidebar.markdown("---")

# Navigation
page = st.sidebar.radio(
    "Navigate",
    [
        "🏠 Incident Overview",
        "🔍 Investigation Details",
        "🔧 Patch Review",
        "📊 Metrics",
        "📋 Audit Log",
    ],
)

# Demo incident selector
st.sidebar.markdown("---")
st.sidebar.subheader("Quick Actions")
scenario_label = st.sidebar.selectbox(
    "Demo Scenario",
    list(_DEMO_SCENARIOS.keys()),
    key="demo_scenario_select",
)

if st.sidebar.button("🚀 Run Demo Pipeline", width="stretch"):
    scenario = _DEMO_SCENARIOS[scenario_label]
    demo_evidence = [
        {
            "source": "log",
            "type": f"{scenario['classification']}_alert",
            "content": {
                "raw_line": (
                    "ERROR: syntax error in SQL query: "
                    "SELECT * FROM users WHERE name = '' OR '1'='1'"
                    if scenario["classification"] == "sql_injection"
                    else (
                        f"ALERT: {scenario['classification']} "
                        f"detected on {scenario['service_name']}"
                    )
                ),
                "file": "app/main.py"
                if scenario["language"] == "python"
                else "controller/UserController.java",
            },
        },
        {
            "source": "source_code",
            "type": "source_file",
            "content": {
                "file_path": "app/main.py"
                if scenario["language"] == "python"
                else "controller/UserController.java",
                "content": (
                    "async def search_users(query: str):\n"
                    "    sql = f\"SELECT * FROM users WHERE name = '{query}'\"\n"
                    "    return db.execute(sql)"
                    if scenario["classification"] == "sql_injection"
                    else f"// Vulnerable handler for {scenario['classification']}"
                ),
                "language": scenario["language"],
            },
        },
    ]

    if is_online:
        result = api_post(
            f"/api/incidents/{scenario['incident_id']}/run",
            {
                "service_name": scenario["service_name"],
                "language": scenario["language"],
                "classification": scenario["classification"],
                "evidence": demo_evidence,
            },
        )
        if result:
            st.session_state.selected_incident_id = scenario["incident_id"]
            st.sidebar.success(f"Demo pipeline completed for {scenario['incident_id']}!")
            st.rerun()
    else:
        inc_rec, pipe_res = run_offline_pipeline(
            incident_id=scenario["incident_id"],
            service_name=scenario["service_name"],
            language=scenario["language"],
            classification=scenario["classification"],
            evidence=demo_evidence if scenario["classification"] == "sql_injection" else None,
            initial_status="pending_approval",
        )
        st.session_state.offline_incidents[scenario["incident_id"]] = inc_rec
        st.session_state.offline_results[scenario["incident_id"]] = pipe_res
        st.session_state.selected_incident_id = scenario["incident_id"]
        st.sidebar.success(f"Offline pipeline completed for {scenario['incident_id']}!")
        st.rerun()


incidents = get_incidents_list(is_online)


# ============================================================
# TAB 1: Incident Overview
# ============================================================
if page == "🏠 Incident Overview":
    st.title("🏠 Incident Overview")

    if not incidents:
        st.info("No incidents yet. Click **Run Demo Pipeline** in the sidebar to start.")
    else:
        col1, col2, col3 = st.columns(3)
        statuses = sorted({i.get("status", "") for i in incidents if i.get("status")})
        languages = sorted({i.get("language", "") for i in incidents if i.get("language")})
        classifications = sorted(
            {i.get("classification", "") for i in incidents if i.get("classification")}
        )

        with col1:
            filter_status = st.multiselect("Filter by Status", statuses, default=statuses)
        with col2:
            filter_lang = st.multiselect("Filter by Language", languages, default=languages)
        with col3:
            filter_class = st.multiselect(
                "Filter by Classification", classifications, default=classifications
            )

        filtered = [
            i
            for i in incidents
            if i.get("status") in filter_status
            and i.get("language") in filter_lang
            and i.get("classification") in filter_class
        ]

        if not filtered:
            st.info("No incidents match the selected filters.")
        else:
            for inc in filtered:
                status_emoji = {
                    "pending_approval": "🔵",
                    "investigating": "🟡",
                    "approved": "🟢",
                    "rejected": "🔴",
                    "detected": "🔴",
                    "error": "⛔",
                }.get(inc.get("status", ""), "⚪")
                with st.container(border=True):
                    row_cols = st.columns([1, 3, 2, 2, 2])
                    row_cols[0].write(status_emoji)
                    row_cols[1].write(
                        f"**{inc.get('incident_id', 'N/A')}** — {inc.get('service_name', 'N/A')}"
                    )
                    row_cols[2].write(f"`{inc.get('classification', 'N/A')}`")
                    row_cols[3].write(inc.get("language", "N/A").upper())
                    row_cols[4].write(inc.get("status", "N/A"))


# ============================================================
# TAB 2: Investigation Details
# ============================================================
elif page == "🔍 Investigation Details":
    st.title("🔍 Investigation Details")

    incident_id = select_incident_id("investigation_incident_id", incidents, is_online)

    if incident_id:
        data = get_incident_detail(incident_id, is_online)

        if data and "pipeline_result" in data:
            result = data["pipeline_result"]

            # Evidence Timeline
            st.subheader("📦 Evidence Timeline")
            evidence = result.get("evidence", [])
            if evidence:
                for i, ev in enumerate(evidence):
                    with st.expander(
                        f"Evidence #{i + 1}: {ev.get('source', 'N/A')} — {ev.get('type', 'N/A')}"
                    ):
                        st.json(ev.get("content", {}))
            else:
                st.info("No evidence collected.")

            # Threat Detection
            st.subheader("🚨 Threat Detection Results")
            threat = result.get("threat_report")
            if threat:
                t_cols = list(st.columns(4))
                t_cols[0].metric("Threat Type", threat.get("threat_type", "N/A"), border=True)
                t_cols[1].metric("CWE", threat.get("cwe_id", "N/A"), border=True)
                t_cols[2].metric(
                    "Severity", str(threat.get("severity", "N/A")).upper(), border=True
                )
                t_cols[3].metric(
                    "Endpoints", len(threat.get("affected_endpoints", [])), border=True
                )
                with st.expander("Full Threat Report"):
                    st.json(threat)
            else:
                st.warning("No threats detected.")

            # Root Cause
            st.subheader("🔬 Root Cause Hypothesis")
            rca = result.get("root_cause")
            if rca:
                st.markdown(f"**Hypothesis:** {rca.get('hypothesis', 'N/A')}")
                st.progress(
                    rca.get("confidence", 0), text=f"Confidence: {rca.get('confidence', 0):.0%}"
                )
                if rca.get("causal_chain"):
                    st.markdown("**Causal Chain:**")
                    for step in rca["causal_chain"]:
                        st.markdown(f"  → {step}")
                if rca.get("alternative_explanations"):
                    with st.expander("Alternative Explanations"):
                        for alt in rca["alternative_explanations"]:
                            st.markdown(f"- {alt}")
            else:
                st.info("Root cause analysis not available.")

            # Context Map
            st.subheader("🗺️ Context Map")
            ctx = result.get("context_map")
            if ctx:
                with st.expander("Affected Files & Functions"):
                    st.json(ctx.get("affected_files", []))
                with st.expander("API Endpoint Map"):
                    st.json(ctx.get("api_endpoint_map", {}))
                with st.expander("Dependency Analysis"):
                    st.json(ctx.get("dependency_analysis", []))
        else:
            st.warning(
                "Incident not found or pipeline not yet run. Try running the demo pipeline first."
            )


# ============================================================
# TAB 3: Patch Review & Approval
# ============================================================
elif page == "🔧 Patch Review":
    st.title("🔧 Patch Review & Approval")

    incident_id = select_incident_id("patch_review_id", incidents, is_online)
    data = get_incident_detail(incident_id, is_online) if incident_id else None

    if data and "pipeline_result" in data:
        result = data["pipeline_result"]
        patches = result.get("candidate_patches", [])
        verification = result.get("verification_results", [])
        approved = result.get("approved_patch")
        code_lang = data.get("language", "python")

        if not patches:
            st.info("No candidate patches available.")
        else:
            for i, patch in enumerate(patches):
                st.subheader(f"Candidate Patch #{i + 1}")

                # Verification badges
                ver = verification[i] if i < len(verification) else {}
                badge_cols = st.columns(3)
                badge_cols[0].metric(
                    "Functional",
                    "✅ PASS" if ver.get("functional_pass") else "❌ FAIL",
                    border=True,
                )
                badge_cols[1].metric(
                    "Security", "✅ PASS" if ver.get("security_pass") else "❌ FAIL", border=True
                )
                badge_cols[2].metric(
                    "Regression",
                    "✅ PASS" if ver.get("regression_pass") else "❌ FAIL",
                    border=True,
                )

                # Diff view
                col_left, col_right = st.columns(2)
                with col_left:
                    st.markdown("**Original Code:**")
                    st.code(patch.get("original_code", "N/A"), language=code_lang)
                with col_right:
                    st.markdown("**Patched Code:**")
                    st.code(patch.get("patched_code", "N/A"), language=code_lang)

                if patch.get("diff"):
                    with st.expander("View Unified Diff"):
                        st.code(patch["diff"], language="diff")

                st.markdown(f"**Explanation:** {patch.get('explanation', 'N/A')}")
                st.markdown("---")

            # Governance package
            if approved:
                st.subheader("📋 Governance Package")
                gov = approved.get("governance", {})

                risk = gov.get("risk_summary", {})
                risk_color = {"low": "🟢", "medium": "🟡", "high": "🔴"}.get(
                    risk.get("risk_level", ""), "⚪"
                )
                st.markdown(f"**Risk Level:** {risk_color} {risk.get('risk_level', 'N/A').upper()}")
                patch_status = approved.get("status", data.get("status", "pending_approval"))
                st.markdown(f"**Current Patch Status:** `{patch_status}`")

                if gov.get("deployment_recommendation"):
                    with st.expander("Deployment Strategy"):
                        st.json(gov["deployment_recommendation"])

                if gov.get("rollback_plan"):
                    with st.expander("Rollback Plan"):
                        st.json(gov["rollback_plan"])

            # Approval buttons
            st.markdown("---")
            st.subheader("🔐 Human Approval Gate")
            col_approve, col_reject = st.columns(2)

            with col_approve:
                if st.button("✅ APPROVE PATCH", type="primary", width="stretch"):
                    if is_online:
                        resp = api_post(
                            f"/api/patches/{incident_id}/approve",
                            {
                                "reviewer": "dashboard_user",
                                "decision": "approved",
                                "reason": "Verified via dashboard review",
                            },
                        )
                        if resp:
                            st.success("Patch APPROVED! Staged deployment initiated.")
                    else:
                        submit_offline_decision(
                            st.session_state.offline_incidents,
                            st.session_state.offline_results,
                            incident_id=incident_id,
                            reviewer="dashboard_user",
                            decision="approved",
                            reason="Verified via offline dashboard review",
                        )
                        st.success("Patch APPROVED! Staged deployment recorded locally.")
                        st.rerun()

            with col_reject:
                reject_reason = st.text_input("Rejection reason", key="reject_reason")
                if st.button("❌ REJECT PATCH", type="secondary", width="stretch"):
                    if is_online:
                        resp = api_post(
                            f"/api/patches/{incident_id}/reject",
                            {
                                "reviewer": "dashboard_user",
                                "decision": "rejected",
                                "reason": reject_reason or "Rejected via dashboard",
                            },
                        )
                        if resp:
                            st.warning("Patch REJECTED. Returning to investigation.")
                    else:
                        submit_offline_decision(
                            st.session_state.offline_incidents,
                            st.session_state.offline_results,
                            incident_id=incident_id,
                            reviewer="dashboard_user",
                            decision="rejected",
                            reason=reject_reason or "Rejected via offline dashboard",
                        )
                        st.warning("Patch REJECTED. Status updated locally.")
                        st.rerun()
    else:
        st.info("No data available. Run the pipeline for an incident first.")


# ============================================================
# TAB 4: Metrics Dashboard
# ============================================================
elif page == "📊 Metrics":
    st.title("📊 Evaluation Metrics")

    raw_metrics = (
        api_get("/api/metrics")
        if is_online
        else compute_offline_metrics(st.session_state.offline_incidents)
    )
    metrics: dict[str, Any] = raw_metrics if isinstance(raw_metrics, dict) else {}

    if metrics:
        m_cols = list(st.columns(4))
        m_cols[0].metric("Total Incidents", metrics.get("total_incidents", 0), border=True)
        m_cols[1].metric("Completed", metrics.get("completed_investigations", 0), border=True)
        m_cols[2].metric("Approved Patches", metrics.get("approved_patches", 0), border=True)
        m_cols[3].metric(
            "Repair Success Rate", f"{metrics.get('repair_success_rate', 0):.0%}", border=True
        )

    st.subheader("Observed Operational Rates")
    total_inc = max(1, metrics.get("total_incidents", 0)) if metrics else 1
    comp_rate = (
        round((metrics.get("completed_investigations", 0) / total_inc) * 100, 1) if metrics else 0.0
    )
    app_rate = round(metrics.get("approval_rate", 0.0) * 100, 1) if metrics else 0.0
    col1, col2 = st.columns(2)

    with col1:
        fig = go.Figure(
            go.Indicator(
                mode="gauge+number",
                value=comp_rate,
                title={"text": "Investigation Completion (%)", "font": {"color": "#0F172A"}},
                number={"font": {"color": "#0F172A"}},
                gauge={
                    "axis": {"range": [0, 100], "tickcolor": "#475569"},
                    "bar": {"color": "#2563EB"},
                    "bgcolor": "#F8FAFC",
                    "steps": [
                        {"range": [0, 60], "color": "#FEE2E2"},
                        {"range": [60, 80], "color": "#FEF3C7"},
                        {"range": [80, 100], "color": "#DCFCE7"},
                    ],
                },
            )
        )
        fig.update_layout(height=300, paper_bgcolor="#FFFFFF", font_color="#0F172A")
        st.plotly_chart(
            fig, width="stretch", alt="Investigation completion gauge from live incident store"
        )

    with col2:
        fig = go.Figure(
            go.Indicator(
                mode="gauge+number",
                value=app_rate,
                title={"text": "Human Approval Rate (%)", "font": {"color": "#0F172A"}},
                number={"font": {"color": "#0F172A"}},
                gauge={
                    "axis": {"range": [0, 100], "tickcolor": "#475569"},
                    "bar": {"color": "#2563EB"},
                    "bgcolor": "#F8FAFC",
                    "steps": [
                        {"range": [0, 60], "color": "#FEE2E2"},
                        {"range": [60, 80], "color": "#FEF3C7"},
                        {"range": [80, 100], "color": "#DCFCE7"},
                    ],
                },
            )
        )
        fig.update_layout(height=300, paper_bgcolor="#FFFFFF", font_color="#0F172A")
        st.plotly_chart(
            fig, width="stretch", alt="Human approval rate gauge from live incident store"
        )

    st.subheader("Incident Status Breakdown (Observed)")
    if incidents:
        status_counts = (
            pd.Series([i.get("status", "unknown") for i in incidents]).value_counts().reset_index()
        )
        status_counts.columns = ["Status", "Count"]
        fig = px.bar(
            status_counts,
            x="Status",
            y="Count",
            title="Current Incidents by Status",
            template="plotly_white",
        )
        fig.update_layout(
            paper_bgcolor="#FFFFFF", plot_bgcolor="#F8FAFC", font_color="#0F172A", height=360
        )
        st.plotly_chart(fig, width="stretch", alt="Bar chart of observed incidents by status")
    else:
        st.info("No observed incidents yet. Run a demo pipeline to view real distribution.")


# ============================================================
# TAB 5: Audit Log
# ============================================================
elif page == "📋 Audit Log":
    st.title("📋 Audit Log")

    incident_id = select_incident_id("audit_id", incidents, is_online)
    data = get_audit_trail(incident_id, is_online) if incident_id else None

    if data:
        logs = data.get("workflow_log", [])
        if logs:
            for entry in logs:
                with st.container(border=True):
                    cols = st.columns([2, 2, 4, 2])
                    cols[0].write(f"🕐 {entry.get('timestamp', 'N/A')[:19]}")
                    cols[1].write(f"🤖 **{entry.get('agent', 'N/A')}**")
                    cols[2].write(entry.get("action", "N/A"))
                    if entry.get("details"):
                        cols[3].json(entry["details"])

            st.markdown("---")
            log_json = json.dumps(logs, indent=2, default=str)
            st.download_button(
                "📥 Export Audit Log (JSON)",
                data=log_json,
                file_name=f"audit_{incident_id}.json",
                mime="application/json",
            )
        else:
            st.info("No audit entries for this incident.")
    else:
        st.info("Incident not found.")
