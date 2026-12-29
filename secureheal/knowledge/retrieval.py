"""Knowledge base & RAG memory — vector retrieval, chunking, and verified/rejected incident memory.

Retrieval-based memory stores approved, redacted historical knowledge and does NOT
constitute model training. Retrieved content cannot override deterministic policies.
"""

from __future__ import annotations

import hashlib
import logging
import re
from pathlib import Path
from typing import Any

from secureheal.core.redaction import redact_data, redact_text

logger = logging.getLogger("secureheal.knowledge")

CWE_KNOWLEDGE: list[dict[str, Any]] = [
    {
        "cwe_id": "CWE-89",
        "name": "SQL Injection",
        "description": "Improper neutralization of special elements used in an SQL command.",
        "repair_patterns": {
            "python": (
                "Use parameterized queries: "
                "cursor.execute('SELECT * FROM users WHERE id = ?', (user_id,))"
            ),
            "java": (
                "Use PreparedStatement: "
                "ps = conn.prepareStatement('SELECT * FROM users WHERE id = ?'); "
                "ps.setString(1, userId);"
            ),
        },
        "guidance": (
            "Never concatenate user input into SQL strings. "
            "Always use parameterized queries or an ORM."
        ),
    },
    {
        "cwe_id": "CWE-79",
        "name": "Cross-Site Scripting (XSS)",
        "description": "Improper neutralization of input during web page generation.",
        "repair_patterns": {
            "python": (
                "Use html.escape() or framework auto-escaping: "
                "from html import escape; safe = escape(user_input)"
            ),
            "java": (
                "Use OWASP Java Encoder: Encode.forHtml(userInput) or use Thymeleaf's auto-escaping"
            ),
        },
        "guidance": (
            "Encode all user-supplied data before rendering in HTML. "
            "Use Content-Security-Policy headers."
        ),
    },
    {
        "cwe_id": "CWE-862",
        "name": "Missing Authorization",
        "description": (
            "The product does not perform an authorization check when "
            "an actor attempts to access a resource."
        ),
        "repair_patterns": {
            "python": (
                "Add dependency injection for auth: "
                "async def endpoint(current_user: User = Depends(get_current_user))"
            ),
            "java": (
                "Add @PreAuthorize or check SecurityContextHolder: "
                "Authentication auth = SecurityContextHolder.getContext().getAuthentication();"
            ),
        },
        "guidance": (
            "Every endpoint accessing protected resources must verify the caller's authorization."
        ),
    },
    {
        "cwe_id": "CWE-918",
        "name": "Server-Side Request Forgery (SSRF)",
        "description": "The server can be induced to make requests to unintended destinations.",
        "repair_patterns": {
            "python": (
                "Validate URLs against allowlist: "
                "from urllib.parse import urlparse; parsed = urlparse(url); "
                "if parsed.hostname not in ALLOWED_HOSTS: raise ValueError"
            ),
            "java": (
                "Validate URL and block private IPs: URL url = new URL(input); "
                "InetAddress addr = InetAddress.getByName(url.getHost()); "
                "if (addr.isSiteLocalAddress()) throw new SecurityException();"
            ),
        },
        "guidance": (
            "Whitelist allowed destinations. Block requests to private IP ranges and localhost."
        ),
    },
    {
        "cwe_id": "CWE-22",
        "name": "Path Traversal",
        "description": "Improper limitation of a pathname to a restricted directory.",
        "repair_patterns": {
            "python": (
                "Canonicalize and validate: "
                "safe = Path(base_dir).joinpath(filename).resolve(); "
                "if not str(safe).startswith(str(Path(base_dir).resolve())): raise ValueError"
            ),
            "java": (
                "Use Path.normalize: "
                "Path resolved = basePath.resolve(userInput).normalize(); "
                "if (!resolved.startsWith(basePath)) throw new SecurityException();"
            ),
        },
        "guidance": (
            "Always resolve and canonicalize paths. "
            "Verify the result stays within the allowed directory."
        ),
    },
    {
        "cwe_id": "CWE-78",
        "name": "OS Command Injection",
        "description": "Improper neutralization of special elements used in an OS command.",
        "repair_patterns": {
            "python": (
                "Use subprocess with list args: "
                "subprocess.run(['ls', '-l', safe_path], shell=False, check=True)"
            ),
            "java": (
                "Use ProcessBuilder with list args: "
                'new ProcessBuilder("ls", "-l", safePath).start();'
            ),
        },
        "guidance": (
            "Never pass user input to shell commands. "
            "Use safe APIs with argument lists instead of shell=True."
        ),
    },
    {
        "cwe_id": "CWE-502",
        "name": "Insecure Deserialization",
        "description": "Deserializing untrusted data can result in arbitrary code execution.",
        "repair_patterns": {
            "python": "Replace pickle with JSON: import json; data = json.loads(user_input)",
            "java": (
                "Use JSON instead of ObjectInputStream: ObjectMapper mapper = new ObjectMapper();"
            ),
        },
        "guidance": (
            "Never deserialize untrusted data with pickle, shelve, "
            "or Java ObjectInputStream. Use JSON or validated schemas."
        ),
    },
    {
        "cwe_id": "CWE-798",
        "name": "Hardcoded Credentials",
        "description": (
            "The product contains hard-coded credentials such as passwords or cryptographic keys."
        ),
        "repair_patterns": {
            "python": (
                "Use environment variables: import os; db_password = os.environ['DB_PASSWORD']"
            ),
            "java": (
                'Use environment variables: String dbPassword = System.getenv("DB_PASSWORD");'
            ),
        },
        "guidance": (
            "Store credentials in environment variables or secret managers. "
            "Never commit secrets to source code."
        ),
    },
]


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 60) -> list[str]:
    """Split long documents into overlapping chunks for RAG ingestion."""
    cleaned = redact_text(text).strip()
    if len(cleaned) <= chunk_size:
        return [cleaned] if cleaned else []
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + chunk_size)
        chunks.append(cleaned[start:end])
        if end >= len(cleaned):
            break
        start = max(0, end - overlap)
    return chunks


def _token_similarity(a: str, b: str) -> float:
    ta = set(re.findall(r"[a-z0-9_]+", a.lower()))
    tb = set(re.findall(r"[a-z0-9_]+", b.lower()))
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


class _LocalDeterministicEmbedding:
    """Offline-safe deterministic embedding function for ChromaDB (zero network downloads)."""

    def __init__(self, dim: int = 128) -> None:
        self.dim = dim

    @staticmethod
    def name() -> str:
        return "secureheal-local-trigram"

    @staticmethod
    def is_legacy() -> bool:
        return False

    def _embed_one(self, text: str) -> list[float]:
        vec = [0.0] * self.dim
        tokens = re.findall(r"[a-z0-9_]+", text.lower())
        for tok in tokens:
            idx = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16) % self.dim
            vec[idx] += 1.0
        norm = sum(v * v for v in vec) ** 0.5 or 1.0
        return [v / norm for v in vec]

    def __call__(self, input: list[str]) -> list[list[float]]:
        return [self._embed_one(t) for t in input]


class KnowledgeBase:
    """RAG memory store backed by ChromaDB with deterministic local fallback."""

    def __init__(self) -> None:
        self._collection: Any = None
        self._rejected_collection: Any = None
        self._client: Any = None
        self._local_docs: dict[str, dict[str, Any]] = {}
        self._local_rejected: dict[str, dict[str, Any]] = {}
        self._seed_local_defaults()

    def _seed_local_defaults(self) -> None:
        for entry in CWE_KNOWLEDGE:
            doc = (
                f"CWE: {entry['cwe_id']} - {entry['name']}\n"
                f"Description: {entry['description']}\n"
                f"Python repair pattern: {entry['repair_patterns'].get('python', 'N/A')}\n"
                f"Java repair pattern: {entry['repair_patterns'].get('java', 'N/A')}\n"
                f"Guidance: {entry['guidance']}"
            )
            self._local_docs[entry["cwe_id"]] = {
                "id": entry["cwe_id"],
                "document": doc,
                "metadata": {
                    "cwe_id": entry["cwe_id"],
                    "name": entry["name"],
                    "category": "cwe_guidance",
                    "verified": True,
                    "reference_only": True,
                },
            }

    def initialize(self, persist_directory: str = "./runtime_data/chroma_data") -> None:
        """Create or load ChromaDB verified and rejected collections."""
        try:
            import chromadb

            Path(persist_directory).mkdir(parents=True, exist_ok=True)
            self._client = chromadb.PersistentClient(path=persist_directory)
            embed_fn = _LocalDeterministicEmbedding()
            self._collection = self._client.get_or_create_collection(
                name="secureheal_knowledge_v2",
                embedding_function=embed_fn,
                metadata={"hnsw:space": "cosine"},
            )
            self._rejected_collection = self._client.get_or_create_collection(
                name="secureheal_rejected_v2",
                embedding_function=embed_fn,
                metadata={"hnsw:space": "cosine"},
            )
            if self._collection.count() == 0:
                self._populate_cwe_knowledge()
            logger.info(
                "Knowledge base initialized (%d verified docs, %d rejected docs)",
                self._collection.count(),
                self._rejected_collection.count(),
            )
        except Exception as exc:
            logger.warning("ChromaDB unavailable (%s) — using local indexed memory fallback", exc)
            self._collection = None
            self._rejected_collection = None

    def _populate_cwe_knowledge(self) -> None:
        if not self._collection:
            return
        docs = [v["document"] for v in self._local_docs.values()]
        metas = [v["metadata"] for v in self._local_docs.values()]
        ids = list(self._local_docs.keys())
        self._collection.add(documents=docs, metadatas=metas, ids=ids)

    def add_security_knowledge(self, documents: list[dict[str, Any]]) -> dict[str, int]:
        """Chunk, redact, deduplicate, and ingest documents into verified knowledge memory."""
        added = 0
        skipped = 0
        for idx, item in enumerate(documents):
            raw_content = str(item.get("content", ""))
            meta = redact_data(dict(item.get("metadata", {})))
            meta["reference_only"] = True
            meta.setdefault("verified", True)

            chunks = chunk_text(raw_content)
            for c_idx, chunk in enumerate(chunks):
                content_hash = hashlib.sha256(chunk.encode("utf-8")).hexdigest()[:16]
                doc_id = item.get("id")
                if doc_id and len(chunks) > 1:
                    doc_id = f"{doc_id}__chunk_{c_idx}"
                doc_id = doc_id or f"mem_{content_hash}"

                if doc_id in self._local_docs or any(
                    d["metadata"].get("content_hash") == content_hash
                    for d in self._local_docs.values()
                ):
                    skipped += 1
                    continue

                meta_chunk = {**meta, "content_hash": content_hash, "chunk_index": c_idx}
                self._local_docs[doc_id] = {"id": doc_id, "document": chunk, "metadata": meta_chunk}
                if self._collection:
                    try:
                        self._collection.upsert(
                            documents=[chunk], metadatas=[meta_chunk], ids=[doc_id]
                        )
                    except Exception as exc:
                        logger.warning("Chroma upsert failed: %s", exc)
                added += 1
        return {"added": added, "skipped_duplicates": skipped}

    def store_rejected_solution(
        self, doc_id: str, content: str, metadata: dict[str, Any] | None = None
    ) -> None:
        """Store rejected repairs separately so future generation avoids repeating mistakes."""
        cleaned = redact_text(content)
        meta = redact_data({**(metadata or {}), "rejected": True, "reference_only": True})
        self._local_rejected[doc_id] = {"id": doc_id, "document": cleaned, "metadata": meta}
        if self._rejected_collection:
            try:
                self._rejected_collection.upsert(
                    documents=[cleaned], metadatas=[meta], ids=[doc_id]
                )
            except Exception as exc:
                logger.warning("Chroma rejected upsert failed: %s", exc)

    def delete_document(self, doc_id: str) -> bool:
        """Remove a document from local and vector storage."""
        removed = bool(self._local_docs.pop(doc_id, None) or self._local_rejected.pop(doc_id, None))
        for col in (self._collection, self._rejected_collection):
            if col:
                try:
                    col.delete(ids=[doc_id])
                except Exception:
                    pass
        return removed

    def query_repair_patterns(
        self,
        vulnerability_type: str,
        language: str,
        k: int = 5,
        metadata_filter: dict[str, Any] | None = None,
    ) -> list[dict[str, Any]]:
        """Retrieve relevant verified repair patterns with source attribution."""
        query_text = f"{vulnerability_type} repair pattern {language}"
        if self._collection and self._collection.count() > 0:
            try:
                kwargs: dict[str, Any] = {
                    "query_texts": [query_text],
                    "n_results": min(k, self._collection.count()),
                }
                if metadata_filter:
                    kwargs["where"] = metadata_filter
                results = self._collection.query(**kwargs)
                docs = results.get("documents", [[]])[0]
                metas = results.get("metadatas", [[]])[0]
                ids = results.get("ids", [[]])[0]
                dists = (
                    results.get("distances", [[]])[0]
                    if results.get("distances")
                    else [0.0] * len(docs)
                )
                return [
                    {
                        "id": doc_id,
                        "document": doc,
                        "metadata": {**meta, "reference_only": True},
                        "score": round(max(0.0, 1.0 - float(dist)), 4),
                        "source": meta.get("cwe_id", meta.get("source_incident_id", doc_id)),
                    }
                    for doc_id, doc, meta, dist in zip(ids, docs, metas, dists)
                ]
            except Exception as exc:
                logger.warning("Chroma query failed (%s); falling back to local search", exc)

        scored = []
        for entry in self._local_docs.values():
            if metadata_filter:
                if any(entry["metadata"].get(fk) != fv for fk, fv in metadata_filter.items()):
                    continue
            sim = _token_similarity(query_text, entry["document"])
            if (
                vulnerability_type.lower() in entry["document"].lower()
                or vulnerability_type.upper() in entry["id"]
            ):
                sim = max(sim, 0.75)
            scored.append(
                {
                    "id": entry["id"],
                    "document": entry["document"],
                    "metadata": {**entry["metadata"], "reference_only": True},
                    "score": round(sim, 4),
                    "source": entry["metadata"].get("cwe_id", entry["id"]),
                }
            )
        scored.sort(key=lambda r: r["score"], reverse=True)
        return scored[:k]

    def query_rejected_solutions(self, query_text: str, k: int = 3) -> list[dict[str, Any]]:
        """Retrieve similar previously rejected solutions to avoid repeating them."""
        scored = [
            {
                "id": item["id"],
                "document": item["document"],
                "metadata": item["metadata"],
                "score": round(_token_similarity(query_text, item["document"]), 4),
            }
            for item in self._local_rejected.values()
        ]
        scored.sort(key=lambda r: r["score"], reverse=True)
        return scored[:k]

    def query_security_guidance(self, cwe_id: str) -> list[dict[str, Any]]:
        """Get guidance for a specific CWE identifier."""
        return self.query_repair_patterns(cwe_id, "", k=3)

    def evaluate_retrieval(self, queries: list[dict[str, str]]) -> dict[str, Any]:
        """Evaluate precision@k on labeled retrieval queries."""
        hits = 0
        for q in queries:
            res = self.query_repair_patterns(q["query"], q.get("language", "python"), k=3)
            expected = q.get("expected_cwe", "")
            if any(
                expected in str(r.get("source", "")) or expected in r.get("document", "")
                for r in res
            ):
                hits += 1
        total = len(queries)
        return {
            "queries_evaluated": total,
            "hits_at_3": hits,
            "recall_at_3": round(hits / total, 4) if total > 0 else 0.0,
        }


knowledge_base = KnowledgeBase()
