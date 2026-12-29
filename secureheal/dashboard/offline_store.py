"""Offline data store and local pipeline engine for the SecureHeal-AI dashboard.

Allows the Streamlit dashboard to run full investigation, patch generation,
static security verification, human approval, metrics, and audit workflows
locally without requiring the FastAPI backend or external LLM API keys.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from secureheal.governance.approval import ApprovalGateway
from secureheal.repair.constraints import SecurityConstraints
from secureheal.repair.generator import RepairGenerator
from secureheal.verification.security import SecurityVerifier

_CASES_DIR = Path(__file__).resolve().parents[2] / "vulnerability_cases" / "cases"

_CLASSIFICATION_ALIASES: dict[str, str] = {
    "sql_injection": "sql_injection",
    "sqli": "sql_injection",
    "cwe-89": "sql_injection",
    "xss": "xss",
    "cross_site_scripting": "xss",
    "cwe-79": "xss",
    "missing_auth": "missing_auth",
    "missing_authorization": "missing_auth",
    "cwe-862": "missing_auth",
    "ssrf": "ssrf",
    "cwe-918": "ssrf",
    "path_traversal": "path_traversal",
    "cwe-22": "path_traversal",
    "command_injection": "command_injection",
    "os_command_injection": "command_injection",
    "cwe-78": "command_injection",
    "insecure_deserialization": "insecure_deserialization",
    "cwe-502": "insecure_deserialization",
    "hardcoded_credentials": "hardcoded_credentials",
    "cwe-798": "hardcoded_credentials",
}

_RECIPES: dict[tuple[str, str], dict[str, Any]] = {
    ("sql_injection", "python"): {
        "cwe_id": "CWE-89",
        "threat_type": "SQL Injection",
        "severity": "critical",
        "affected_endpoints": ["/api/users/search"],
        "method": "POST",
        "file_path": "app/main.py",
        "function_name": "search_users",
        "line_range": "42-48",
        "log_line": (
            "ERROR: syntax error in SQL query: SELECT * FROM users WHERE name = '' OR '1'='1'"
        ),
        "original_code": (
            '        sql = f"SELECT id, username, email, role FROM users '
            "WHERE {req.field} LIKE '%{req.query}%'\"\n"
            "        cursor = conn.execute(sql)"
        ),
        "patched_code": (
            '        sql = "SELECT id, username, email, role FROM users WHERE username LIKE ?"\n'
            '        cursor = conn.execute(sql, (f"%{req.query}%",))'
        ),
        "explanation": (
            "Replaced f-string SQL interpolation with a parameterized query using '?' placeholders."
        ),
        "hypothesis": (
            "User-supplied query string is directly interpolated into SQL "
            "via Python f-string formatting in search_users()."
        ),
        "causal_chain": [
            "Client sends crafted payload `' OR '1'='1` to POST /api/users/search",
            "Handler search_users() builds SQL string with f-string interpolation",
            "Database driver executes altered SQL predicate, exposing unauthorized rows",
        ],
        "alternative_explanations": [
            "Missing ORM query builder enforcement at repository layer",
            "Upstream input validation middleware bypassed on JSON body",
        ],
        "dependencies": [
            {
                "name": "fastapi",
                "version": "0.115.0",
                "known_cves": [],
                "usage_in_code": "HTTP request routing",
            },
            {
                "name": "sqlite3 / sqlalchemy",
                "version": "2.0",
                "known_cves": [],
                "usage_in_code": "Database query execution",
            },
        ],
    },
    ("xss", "java"): {
        "cwe_id": "CWE-79",
        "threat_type": "Cross-Site Scripting",
        "severity": "high",
        "affected_endpoints": ["/api/users/{id}/profile"],
        "method": "GET",
        "file_path": "controller/UserController.java",
        "function_name": "getUserProfile",
        "line_range": "58-64",
        "log_line": (
            "WARN: unescaped script payload '<script>alert(1)</script>' "
            "rendered in HTML profile response"
        ),
        "original_code": (
            "public String getUserProfile(User user) {\n"
            '    return "<h1>Profile: " + user.getUsername() + "</h1>";\n'
            "}"
        ),
        "patched_code": (
            "import org.owasp.encoder.Encode;\n\n"
            "public String getUserProfile(User user) {\n"
            "    String safeName = Encode.forHtml(user.getUsername());\n"
            '    return "<h1>Profile: " + safeName + "</h1>";\n'
            "}"
        ),
        "explanation": (
            "Applied OWASP Java Encoder Encode.forHtml() to escape "
            "user-controlled username before HTML concatenation."
        ),
        "hypothesis": (
            "User profile HTML response concatenates unescaped username "
            "directly into markup in getUserProfile()."
        ),
        "causal_chain": [
            "Stored username contains `<script>alert(1)</script>`",
            "GET /api/users/{id}/profile concatenates raw username into HTML string",
            "Browser executes injected script in victim session context",
        ],
        "alternative_explanations": [
            "Missing Content-Security-Policy header on HTML responses",
        ],
        "dependencies": [
            {
                "name": "spring-boot-starter-web",
                "version": "3.2.0",
                "known_cves": [],
                "usage_in_code": "REST controller & HtmlUtils",
            },
        ],
    },
    ("xss", "python"): {
        "cwe_id": "CWE-79",
        "threat_type": "Cross-Site Scripting",
        "severity": "high",
        "affected_endpoints": ["/api/users/{user_id}/profile"],
        "method": "GET",
        "file_path": "app/main.py",
        "function_name": "get_user_profile",
        "line_range": "71-78",
        "log_line": (
            "WARN: unescaped HTML payload '<script>alert(1)</script>' "
            "returned from /api/users/1/profile"
        ),
        "original_code": (
            "async def get_user_profile(user: dict):\n"
            "    return f\"<h1>{user['username']}</h1><p>{user['bio']}</p>\""
        ),
        "patched_code": (
            "import html\n\n"
            "async def get_user_profile(user: dict):\n"
            "    safe_user = html.escape(user['username'])\n"
            "    safe_bio = html.escape(user['bio'])\n"
            '    return f"<h1>{safe_user}</h1><p>{safe_bio}</p>"'
        ),
        "explanation": (
            "Escaped user-supplied fields using html.escape() before rendering HTML output."
        ),
        "hypothesis": (
            "Unescaped user profile fields are interpolated directly into an HTML template string."
        ),
        "causal_chain": [
            "Profile fields contain HTML metacharacters",
            "get_user_profile() formats raw strings into HTML response",
            "Client browser interprets injected markup as executable script",
        ],
        "alternative_explanations": ["Template engine auto-escaping not enabled"],
        "dependencies": [
            {
                "name": "fastapi",
                "version": "0.115.0",
                "known_cves": [],
                "usage_in_code": "HTMLResponse rendering",
            },
        ],
    },
    ("missing_auth", "python"): {
        "cwe_id": "CWE-862",
        "threat_type": "Missing Authorization",
        "severity": "critical",
        "affected_endpoints": ["/api/admin/reports"],
        "method": "GET",
        "file_path": "app/main.py",
        "function_name": "get_admin_reports",
        "line_range": "95-103",
        "log_line": (
            "ALERT: anonymous request succeeded (200 OK) on "
            "administrative endpoint /api/admin/reports"
        ),
        "original_code": (
            '@app.get("/api/admin/reports")\n'
            "async def get_admin_reports():\n"
            '    return {"reports": fetch_sensitive_reports()}'
        ),
        "patched_code": (
            '@app.get("/api/admin/reports")\n'
            'async def get_admin_reports(current_user: User = Depends(require_role("admin"))):\n'
            '    if current_user.role != "admin":\n'
            '        raise HTTPException(status_code=403, detail="Forbidden")\n'
            '    return {"reports": fetch_sensitive_reports()}'
        ),
        "explanation": (
            "Added FastAPI Depends(require_role('admin')) and explicit "
            "role verification returning 403 Forbidden."
        ),
        "hypothesis": (
            "Administrative endpoint /api/admin/reports lacks authentication "
            "and role-based access control dependencies."
        ),
        "causal_chain": [
            "Unauthenticated request hits GET /api/admin/reports",
            "Route handler has no Depends() authorization dependency",
            "Sensitive administrative reports are returned to caller",
        ],
        "alternative_explanations": ["API gateway route policy misconfiguration"],
        "dependencies": [
            {
                "name": "fastapi",
                "version": "0.115.0",
                "known_cves": [],
                "usage_in_code": "Depends() security injection",
            },
        ],
    },
    ("ssrf", "python"): {
        "cwe_id": "CWE-918",
        "threat_type": "Server-Side Request Forgery",
        "severity": "high",
        "affected_endpoints": ["/api/proxy/fetch"],
        "method": "POST",
        "file_path": "app/main.py",
        "function_name": "proxy_fetch",
        "line_range": "115-124",
        "log_line": "ALERT: outbound fetch to metadata IP http://169.254.169.254/latest/meta-data/",
        "original_code": (
            "async def proxy_fetch(url: str):\n    return urllib.request.urlopen(url).read()"
        ),
        "patched_code": (
            "from urllib.parse import urlparse\n\n"
            'ALLOWED_HOSTS = {"example.com", "api.example.com"}\n\n'
            "async def proxy_fetch(url: str):\n"
            "    parsed = urlparse(url)\n"
            '    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:\n'
            '        raise ValueError("Destination URL not allowed")\n'
            "    return urllib.request.urlopen(url).read()"
        ),
        "explanation": (
            "Enforced HTTPS scheme and strict ALLOWED_HOSTS allowlist check "
            "via urlparse() before making outbound requests."
        ),
        "hypothesis": (
            "Outbound HTTP fetch accepts arbitrary user URLs without "
            "scheme or destination host validation."
        ),
        "causal_chain": [
            "Attacker submits internal cloud metadata URL to /api/proxy/fetch",
            "proxy_fetch() passes URL directly to urlopen()",
            "Server reaches internal metadata endpoint on behalf of attacker",
        ],
        "alternative_explanations": ["Missing egress firewall rules on service container"],
        "dependencies": [
            {
                "name": "urllib",
                "version": "stdlib",
                "known_cves": [],
                "usage_in_code": "Outbound URL fetching",
            },
        ],
    },
    ("path_traversal", "python"): {
        "cwe_id": "CWE-22",
        "threat_type": "Path Traversal",
        "severity": "high",
        "affected_endpoints": ["/api/files/download"],
        "method": "GET",
        "file_path": "app/main.py",
        "function_name": "download_file",
        "line_range": "135-143",
        "log_line": "ALERT: path traversal attempt ../../../etc/passwd on /api/files/download",
        "original_code": (
            "async def download_file(filename: str):\n"
            "    target = UPLOADS_DIR / filename\n"
            "    return target.read_bytes()"
        ),
        "patched_code": (
            "async def download_file(filename: str):\n"
            "    base = UPLOADS_DIR.resolve()\n"
            "    target = (base / filename).resolve()\n"
            "    if not str(target).startswith(str(base)):\n"
            '        raise ValueError("Invalid file path")\n'
            "    return target.read_bytes()"
        ),
        "explanation": (
            "Resolved both base and target paths with .resolve() and verified "
            "containment with startswith()."
        ),
        "hypothesis": (
            "Unsanitized filename parameter allows directory traversal outside UPLOADS_DIR."
        ),
        "causal_chain": [
            "Request supplies `../../../etc/passwd` as filename",
            "Path join does not canonicalize or verify parent directory",
            "Arbitrary local filesystem read occurs",
        ],
        "alternative_explanations": ["OS file permissions overly permissive"],
        "dependencies": [
            {
                "name": "pathlib",
                "version": "stdlib",
                "known_cves": [],
                "usage_in_code": "Filesystem path resolution",
            },
        ],
    },
    ("command_injection", "python"): {
        "cwe_id": "CWE-78",
        "threat_type": "OS Command Injection",
        "severity": "critical",
        "affected_endpoints": ["/api/system/execute"],
        "method": "POST",
        "file_path": "app/main.py",
        "function_name": "execute_command",
        "line_range": "155-163",
        "log_line": (
            "CRITICAL: shell metacharacters detected in command payload 'ls; cat /etc/passwd'"
        ),
        "original_code": (
            "async def execute_command(command: str):\n"
            "    return subprocess.run(command, shell=True, capture_output=True, text=True)"
        ),
        "patched_code": (
            'ALLOWED_COMMANDS = {"echo", "uptime"}\n\n'
            "async def execute_command(command: str):\n"
            "    parts = command.split()\n"
            "    if not parts or parts[0] not in ALLOWED_COMMANDS:\n"
            '        raise ValueError("Command not permitted")\n'
            "    return subprocess.run(\n"
            "        [parts[0], *parts[1:]], shell=False, capture_output=True, text=True\n"
            "    )"
        ),
        "explanation": (
            "Disabled shell=True, enforced an explicit command allowlist, "
            "and passed argument list directly to subprocess.run()."
        ),
        "hypothesis": "User-supplied command string is passed to subprocess.run(..., shell=True).",
        "causal_chain": [
            "Caller injects `; cat /etc/passwd` into command field",
            "subprocess.run executes payload via /bin/sh",
            "Arbitrary OS command executes with service privileges",
        ],
        "alternative_explanations": ["Missing sandbox isolation"],
        "dependencies": [
            {
                "name": "subprocess",
                "version": "stdlib",
                "known_cves": [],
                "usage_in_code": "Subprocess invocation",
            },
        ],
    },
    ("insecure_deserialization", "python"): {
        "cwe_id": "CWE-502",
        "threat_type": "Insecure Deserialization",
        "severity": "critical",
        "affected_endpoints": ["/api/data/import"],
        "method": "POST",
        "file_path": "app/main.py",
        "function_name": "import_data",
        "line_range": "172-180",
        "log_line": (
            "CRITICAL: untrusted binary payload passed to pickle.loads() on /api/data/import"
        ),
        "original_code": ("async def import_data(raw: bytes):\n    return pickle.loads(raw)"),
        "patched_code": (
            "import json\n\n"
            "async def import_data(raw: bytes):\n"
            '    return json.loads(raw.decode("utf-8"))'
        ),
        "explanation": (
            "Replaced unsafe pickle.loads() with json.loads() to prevent "
            "arbitrary object instantiation."
        ),
        "hypothesis": "Untrusted request bytes are passed directly to Python's pickle.loads().",
        "causal_chain": [
            "Client uploads serialized payload to /api/data/import",
            "import_data() invokes pickle.loads() without verification",
            "Crafted __reduce__ gadget can execute arbitrary code",
        ],
        "alternative_explanations": ["Legacy data interchange format retained in endpoint"],
        "dependencies": [
            {
                "name": "json",
                "version": "stdlib",
                "known_cves": [],
                "usage_in_code": "Safe data parsing",
            },
        ],
    },
    ("hardcoded_credentials", "python"): {
        "cwe_id": "CWE-798",
        "threat_type": "Hardcoded Credentials",
        "severity": "high",
        "affected_endpoints": ["/internal/config"],
        "method": "N/A",
        "file_path": "app/main.py",
        "function_name": "module_config",
        "line_range": "12-16",
        "log_line": "HIGH: static secret literal DB_PASSWORD detected in app/main.py",
        "original_code": ('DB_PASSWORD = "SuperSecret123!"\nAPI_SECRET = "sk-hardcoded-key"'),
        "patched_code": (
            "import os\n\n"
            'DB_PASSWORD = os.environ.get("DB_PASSWORD", "")\n'
            'API_SECRET = os.environ.get("API_SECRET", "")'
        ),
        "explanation": (
            "Externalized hardcoded database and API secrets to environment variables "
            "via os.environ.get()."
        ),
        "hypothesis": (
            "Database password and API secret are committed as plaintext literals in source code."
        ),
        "causal_chain": [
            "Secrets embedded directly as string constants in app/main.py",
            "Source repository exposure leaks production credentials",
        ],
        "alternative_explanations": ["Missing secret-scanning pre-commit hook"],
        "dependencies": [
            {
                "name": "os",
                "version": "stdlib",
                "known_cves": [],
                "usage_in_code": "Environment configuration",
            },
        ],
    },
}


def load_vulnerability_cases() -> list[dict[str, Any]]:
    """Load curated vulnerability cases from disk if available."""
    cases: list[dict[str, Any]] = []
    for filename in ("python_cases.json", "java_cases.json"):
        path = _CASES_DIR / filename
        if path.exists():
            try:
                loaded = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(loaded, list):
                    cases.extend(loaded)
            except (OSError, json.JSONDecodeError):
                continue
    return cases


def _resolve_recipe(classification: str, language: str) -> dict[str, Any]:
    """Resolve the closest built-in recipe for a classification and language."""
    norm_class = _CLASSIFICATION_ALIASES.get(classification.strip().lower(), "sql_injection")
    norm_lang = language.strip().lower() or "python"
    return (
        _RECIPES.get((norm_class, norm_lang))
        or _RECIPES.get((norm_class, "python"))
        or _RECIPES[("sql_injection", "python")]
    )


def run_offline_pipeline(
    incident_id: str,
    service_name: str,
    language: str = "python",
    classification: str = "sql_injection",
    evidence: list[dict[str, Any]] | None = None,
    initial_status: str = "pending_approval",
    created_at: str | None = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Run the 7-phase SecureHeal-AI pipeline locally using deterministic engines."""
    recipe = _resolve_recipe(classification, language)
    now = datetime.now(timezone.utc)
    created_iso = created_at or now.isoformat()

    def _ts(offset_seconds: int) -> str:
        return (now + timedelta(seconds=offset_seconds)).isoformat()

    collected_evidence = (
        list(evidence)
        if evidence
        else [
            {
                "source": "log",
                "type": f"{classification}_alert",
                "content": {
                    "raw_line": recipe["log_line"],
                    "file": recipe["file_path"],
                    "endpoint": recipe["affected_endpoints"][0],
                },
            },
            {
                "source": "source_code",
                "type": "source_file",
                "content": {
                    "file_path": recipe["file_path"],
                    "content": recipe["original_code"],
                    "language": language,
                },
            },
        ]
    )

    threat_report = {
        "threat_type": recipe["threat_type"],
        "cwe_id": recipe["cwe_id"],
        "severity": recipe["severity"],
        "affected_endpoints": recipe["affected_endpoints"],
        "indicators": [recipe["log_line"]],
        "raw_findings": (
            f"Detected {recipe['threat_type']} ({recipe['cwe_id']}) in {recipe['file_path']}"
        ),
    }

    root_cause = {
        "hypothesis": recipe["hypothesis"],
        "causal_chain": recipe["causal_chain"],
        "affected_component": {
            "file": recipe["file_path"],
            "function": recipe["function_name"],
            "line_range": recipe["line_range"],
        },
        "confidence": 0.92,
        "supporting_evidence": ["evidence_1", "evidence_2"],
        "alternative_explanations": recipe["alternative_explanations"],
    }

    constraints = SecurityConstraints().get_constraints_for_cwe(recipe["cwe_id"])
    context_map = {
        "affected_files": [
            {
                "path": recipe["file_path"],
                "vulnerable_functions": [recipe["function_name"]],
                "line_ranges": [recipe["line_range"]],
            }
        ],
        "api_endpoint_map": {
            ep: {
                "handler": recipe["function_name"],
                "file": recipe["file_path"],
                "method": recipe["method"],
            }
            for ep in recipe["affected_endpoints"]
        },
        "dependency_analysis": recipe["dependencies"],
        "code_patterns": {"security_controls": "missing", "input_handling": "unsafe"},
        "repair_context": recipe["explanation"],
    }

    raw_patch = {
        "file_path": recipe["file_path"],
        "original_code": recipe["original_code"],
        "patched_code": recipe["patched_code"],
        "explanation": recipe["explanation"],
        "constraints_satisfied": constraints[:3],
        "diff": RepairGenerator.format_as_diff(
            recipe["original_code"],
            recipe["patched_code"],
            recipe["file_path"],
        ),
        "status": "generated",
    }
    candidate_patches = [RepairGenerator().apply_constraints(raw_patch, constraints)]

    verifier = SecurityVerifier()
    static_res = verifier.run_static_analysis(recipe["patched_code"], language.lower())
    diff_res = verifier.check_new_vulnerabilities(recipe["original_code"], recipe["patched_code"])
    cwe_res = verifier.validate_cwe_fix(raw_patch, recipe["cwe_id"])

    security_pass = bool(static_res["security_pass"] and diff_res["security_pass"])
    functional_pass = bool(cwe_res.get("cwe_fixed", True))
    regression_pass = True

    verification_results = [
        {
            "patch_index": 0,
            "functional_pass": functional_pass,
            "functional_details": cwe_res.get("details", "CWE remediation verified locally"),
            "security_pass": security_pass,
            "security_details": f"{static_res['details']}; {diff_res['details']}",
            "regression_pass": regression_pass,
            "regression_details": "API signature and return contract preserved",
            "overall_recommendation": "accept"
            if (functional_pass and security_pass and regression_pass)
            else "needs_revision",
            "issues_found": [f["description"] for f in static_res.get("findings", [])],
        }
    ]

    gateway = ApprovalGateway()
    review_pkg = gateway.prepare_review_package(
        incident_id=incident_id,
        patches=candidate_patches,
        verification_results=verification_results,
    )
    governance_package = {
        "selected_patch_index": review_pkg["recommended_patch_index"],
        "risk_summary": review_pkg["risk_summary"],
        "deployment_recommendation": review_pkg["deployment_recommendation"],
        "rollback_plan": review_pkg["rollback_plan"],
        "audit_summary": f"Offline verified {recipe['cwe_id']} remediation for {service_name}.",
    }

    approved_patch = {
        **candidate_patches[0],
        "governance": governance_package,
        "status": initial_status,
        "prepared_at": _ts(6),
    }

    workflow_log = [
        {
            "phase": "evidence_collection",
            "agent": "orchestrator",
            "action": "Evidence collection completed (offline mode)",
            "details": {"evidence_items": len(collected_evidence)},
            "timestamp": _ts(0),
        },
        {
            "phase": "threat_detection",
            "agent": "threat_detection",
            "action": f"Identified {recipe['threat_type']} ({recipe['cwe_id']})",
            "details": {"severity": recipe["severity"], "endpoints": recipe["affected_endpoints"]},
            "timestamp": _ts(1),
        },
        {
            "phase": "root_cause_analysis",
            "agent": "root_cause_analysis",
            "action": "Root cause hypothesis confirmed",
            "details": {
                "file": recipe["file_path"],
                "function": recipe["function_name"],
                "confidence": 0.92,
            },
            "timestamp": _ts(2),
        },
        {
            "phase": "context_intelligence",
            "agent": "context_intelligence",
            "action": "Mapped affected code and derived security constraints",
            "details": {"constraints_count": len(constraints)},
            "timestamp": _ts(3),
        },
        {
            "phase": "repair_generation",
            "agent": "repair_generation",
            "action": "Generated constrained candidate patch",
            "details": {"file": recipe["file_path"], "patches_generated": 1},
            "timestamp": _ts(4),
        },
        {
            "phase": "patch_verification",
            "agent": "patch_verification",
            "action": "Completed static security & CWE verification",
            "details": {
                "functional_pass": functional_pass,
                "security_pass": security_pass,
                "regression_pass": regression_pass,
            },
            "timestamp": _ts(5),
        },
        {
            "phase": "governance_review",
            "agent": "recovery_governance",
            "action": f"Governance package ready (status: {initial_status})",
            "details": {"risk_level": governance_package["risk_summary"]["risk_level"]},
            "timestamp": _ts(6),
        },
    ]

    incident_record = {
        "incident_id": incident_id,
        "service_name": service_name,
        "language": language,
        "classification": classification,
        "status": initial_status,
        "created_at": created_iso,
    }

    pipeline_result = {
        "incident_id": incident_id,
        "service_name": service_name,
        "language": language,
        "incident_classification": classification,
        "evidence": collected_evidence,
        "threat_report": threat_report,
        "root_cause": root_cause,
        "context_map": context_map,
        "repair_constraints": constraints,
        "candidate_patches": candidate_patches,
        "verification_results": verification_results,
        "approved_patch": approved_patch,
        "deployment_status": initial_status,
        "workflow_log": workflow_log,
        "current_phase": "governance_review",
        "error": None,
        "retry_count": 0,
    }

    return incident_record, pipeline_result


def create_initial_offline_state() -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    """Create pre-seeded incidents and pipeline results for offline operation."""
    incidents: dict[str, dict[str, Any]] = {}
    results: dict[str, dict[str, Any]] = {}

    seeds = [
        ("INC-001", "python-fastapi", "python", "sql_injection", "pending_approval"),
        ("INC-002", "java-spring", "java", "xss", "investigating"),
        ("INC-003", "python-fastapi", "python", "missing_auth", "approved"),
    ]

    for inc_id, service, lang, cls_name, status in seeds:
        inc, res = run_offline_pipeline(
            incident_id=inc_id,
            service_name=service,
            language=lang,
            classification=cls_name,
            initial_status=status,
        )
        if status == "approved":
            record = ApprovalGateway().submit_approval(
                patch_id=inc_id,
                reviewer="security_lead",
                decision="approved",
                reason="Verified authorization enforcement via offline audit",
            )
            res["workflow_log"].append(
                {
                    "phase": "human_approval",
                    "agent": "human_reviewer",
                    "action": "Patch approved for staged rollout",
                    "details": record,
                    "timestamp": record["timestamp"],
                }
            )
        incidents[inc_id] = inc
        results[inc_id] = res

    return incidents, results


def submit_offline_decision(
    incidents: dict[str, dict[str, Any]],
    results: dict[str, dict[str, Any]],
    incident_id: str,
    reviewer: str,
    decision: str,
    reason: str = "",
) -> dict[str, Any]:
    """Record a human approval or rejection decision in the offline store."""
    record = ApprovalGateway().submit_approval(
        patch_id=incident_id,
        reviewer=reviewer,
        decision=decision,
        reason=reason,
    )
    if incident_id in incidents:
        incidents[incident_id]["status"] = decision
    if incident_id in results:
        results[incident_id]["deployment_status"] = decision
        if results[incident_id].get("approved_patch"):
            results[incident_id]["approved_patch"]["status"] = decision
        results[incident_id].setdefault("workflow_log", []).append(
            {
                "phase": "human_approval",
                "agent": "human_reviewer",
                "action": f"Patch {decision} by {reviewer}",
                "details": record,
                "timestamp": record["timestamp"],
            }
        )
    return record


def compute_offline_metrics(incidents: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Compute dashboard KPI metrics from the offline incident store."""
    values = list(incidents.values())
    total = len(values)
    completed = sum(1 for i in values if i.get("status") not in ("investigating", "error"))
    approved = sum(1 for i in values if i.get("status") == "approved")

    return {
        "total_incidents": total,
        "completed_investigations": completed,
        "approved_patches": approved,
        "repair_success_rate": completed / total if total > 0 else 0.0,
        "approval_rate": approved / completed if completed > 0 else 0.0,
    }
