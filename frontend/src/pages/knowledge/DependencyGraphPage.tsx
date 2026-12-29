import React, { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Background, Controls, MiniMap, Node, ReactFlow } from "@xyflow/react";
import { apiRequest } from "../../api/client";
import { EmptyState, ErrorBanner, LoadingSkeleton, StatusBadge, useToast } from "../../components/ui/Primitives";

export const RootCausePage: React.FC = () => {
  const [causes, setCauses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ root_causes: any[] }>("/api/root-causes")
      .then((d) => setCauses(d.root_causes || []))
      .catch((e: any) => setError(e?.message || "Failed to load root cause hypotheses."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <h1 className="text-[24px] font-semibold tracking-tight">Root Cause Analysis</h1>
        <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
          Ranked causal explanations distinguishing directly observed telemetry from AI-inferred hypotheses.
        </p>
      </div>

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      {causes.length === 0 ? (
        <EmptyState
          title="No root cause reports recorded"
          description="Execute the investigation workflow on an incident to view ranked root cause hypotheses and causal chains."
        />
      ) : (
        <div className="space-y-3">
          {causes.map((r) => (
            <article key={r.id} className="sh-panel p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-[16px] font-semibold">{r.hypothesis}</h2>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.is_inferred ? "AI-Inferred Hypothesis" : "Observed"} />
                  {r.confidence != null && (
                    <span className="font-mono text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                      Score {(Number(r.confidence) * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="text-[12px] font-mono text-[#68736F] dark:text-[#A4B1AA]">
                Affected component: {r.affected_component?.file || "unknown"} (
                {r.affected_component?.function || "module scope"})
              </div>

              {r.causal_chain?.length > 0 && (
                <div className="pt-2 border-t border-[#EEF1ED] dark:border-[#27332E]">
                  <div className="text-[12px] font-semibold mb-1.5">Causal Event Chain</div>
                  <ol className="list-decimal list-inside space-y-1 text-[13px] text-[#242927] dark:text-[#E9EFEB]">
                    {r.causal_chain.map((step: string, idx: number) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const DependencyGraphPage: React.FC = () => {
  const { notify } = useToast();
  const [graphData, setGraphData] = useState<any>({ nodes: [], edges: [], stats: {} });
  const [originFilter, setOriginFilter] = useState("");
  const [nodeTypeFilter, setNodeTypeFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedNode, setSelectedNode] = useState<any>(null);
  const [impactInfo, setImpactInfo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rebuilding, setRebuilding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = originFilter ? `?origin=${encodeURIComponent(originFilter)}` : "";
      const data = await apiRequest(`/api/knowledge-graph${qs}`);
      setGraphData(data);
    } finally {
      setLoading(false);
    }
  }, [originFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const rebuild = async () => {
    setRebuilding(true);
    try {
      await apiRequest("/api/knowledge-graph/build?app_name=python-fastapi-target", { method: "POST" });
      notify("Rebuilt dependency knowledge graph from source modules.", "success");
      load();
    } finally {
      setRebuilding(false);
    }
  };

  const handleNodeClick = async (_: any, rfNode: Node) => {
    const raw = (graphData.nodes || []).find((n: any) => n.id === rfNode.id);
    setSelectedNode(raw || { id: rfNode.id, label: String(rfNode.data?.label || rfNode.id) });
    try {
      const imp = await apiRequest(`/api/knowledge-graph/impact/${encodeURIComponent(rfNode.id)}`);
      setImpactInfo(imp);
    } catch {
      setImpactInfo(null);
    }
  };

  const nodeTypes = useMemo(() => {
    const set = new Set<string>();
    (graphData.nodes || []).forEach((n: any) => {
      if (n.node_type) set.add(n.node_type);
    });
    return Array.from(set);
  }, [graphData.nodes]);

  const filteredRawNodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (graphData.nodes || [])
      .filter((n: any) => nodeTypeFilter === "all" || n.node_type === nodeTypeFilter)
      .filter((n: any) => !q || `${n.label} ${n.node_type} ${n.id}`.toLowerCase().includes(q))
      .slice(0, 70);
  }, [graphData.nodes, nodeTypeFilter, query]);

  const visibleNodeIds = useMemo(() => new Set(filteredRawNodes.map((n: any) => n.id)), [filteredRawNodes]);

  const rfNodes = useMemo(
    () =>
      filteredRawNodes.map((n: any, idx: number) => {
        const t = n.node_type || "Module";
        let bg = "#FFFFFF";
        let border = "#DFE4E0";
        if (t === "Incident") {
          bg = "#FCF5EE";
          border = "#C66A28";
        } else if (t === "Root Cause") {
          bg = "#FBF1F1";
          border = "#B64040";
        } else if (t === "Application" || t === "Service") {
          bg = "#EEF1ED";
          border = "#173C35";
        } else if (t === "Repair") {
          bg = "#EDF6F3";
          border = "#176B5B";
        }
        return {
          id: n.id,
          position: { x: (idx % 4) * 240, y: Math.floor(idx / 4) * 105 },
          data: { label: `${t}: ${n.label}` },
          style: {
            fontSize: 11,
            fontFamily: "IBM Plex Sans, sans-serif",
            borderRadius: 6,
            border: `1px solid ${border}`,
            padding: "8px 10px",
            background: bg,
            color: "#242927",
            width: 210,
          },
        };
      }),
    [filteredRawNodes]
  );

  const rfEdges = useMemo(
    () =>
      (graphData.edges || [])
        .filter((e: any) => visibleNodeIds.has(e.source) && visibleNodeIds.has(e.target))
        .slice(0, 120)
        .map((e: any) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: `${e.relation} (${e.origin === "ai_inferred" ? "inferred" : "observed"})`,
          style: {
            stroke: e.origin === "ai_inferred" ? "#C66A28" : "#176B5B",
            strokeDasharray: e.origin === "ai_inferred" ? "4 3" : undefined,
            strokeWidth: 1.5,
          },
          labelStyle: { fontSize: 9, fill: "#68736F" },
        })),
    [graphData.edges, visibleNodeIds]
  );

  const connectedEdges = useMemo(() => {
    if (!selectedNode) return [];
    return (graphData.edges || []).filter(
      (e: any) => e.source === selectedNode.id || e.target === selectedNode.id
    );
  }, [graphData.edges, selectedNode]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Dependency & Knowledge Graph</h1>
          <p className="text-[13px] text-[#68736F] dark:text-[#A4B1AA] mt-0.5">
            Factual AST/runtime dependencies (solid green) vs AI-inferred causal links (dashed amber).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#68736F] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find node..."
              className="sh-input pl-8 pr-3 py-1.5 text-[12px] w-44"
            />
          </div>

          <select
            aria-label="Filter by relationship origin"
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[12px]"
          >
            <option value="">All Origins</option>
            <option value="observed">Observed Only</option>
            <option value="ai_inferred">AI-Inferred Only</option>
          </select>

          <select
            aria-label="Filter by node category"
            value={nodeTypeFilter}
            onChange={(e) => setNodeTypeFilter(e.target.value)}
            className="sh-input px-2.5 py-1.5 text-[12px]"
          >
            <option value="all">All Categories</option>
            {nodeTypes.map((nt) => (
              <option key={nt} value={nt}>{nt}</option>
            ))}
          </select>

          <button
            type="button"
            disabled={rebuilding}
            onClick={rebuild}
            className="sh-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rebuilding ? "animate-spin" : ""}`} />
            <span>Rebuild From Source</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
        <span>Nodes: <strong className="text-[#242927] dark:text-[#E9EFEB] font-mono">{graphData.stats?.total_nodes ?? 0}</strong></span>
        <span>Observed edges: <strong className="text-[#176B5B] dark:text-[#65B69D] font-mono">{graphData.stats?.observed_edges ?? 0}</strong></span>
        <span>AI-inferred edges: <strong className="text-[#C66A28] font-mono">{graphData.stats?.ai_inferred_edges ?? 0}</strong></span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Main Graph Canvas */}
        <div className="lg:col-span-9 h-[540px] sh-panel overflow-hidden">
          {loading ? (
            <div className="p-6"><LoadingSkeleton rows={6} /></div>
          ) : rfNodes.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="Knowledge graph has no matching nodes"
                description="Click Rebuild From Source or run an incident workflow to map application dependencies and evidence."
              />
            </div>
          ) : (
            <ReactFlow nodes={rfNodes} edges={rfEdges} onNodeClick={handleNodeClick} fitView>
              <Background color="#DFE4E0" gap={20} />
              <Controls />
              <MiniMap />
            </ReactFlow>
          )}
        </div>

        {/* Contextual Node Inspector */}
        <aside className="lg:col-span-3 sh-panel p-4 space-y-3 h-[540px] overflow-y-auto">
          <h2 className="text-[15px] font-semibold border-b border-[#DFE4E0] dark:border-[#35433D] pb-2">
            Node Inspector
          </h2>
          {!selectedNode ? (
            <p className="text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
              Click any node in the graph canvas to inspect properties, connected edges, and change impact downstream paths.
            </p>
          ) : (
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Category</div>
                <div className="mt-0.5"><StatusBadge status={selectedNode.node_type || "Node"} /></div>
              </div>
              <div>
                <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Label</div>
                <div className="font-medium mt-0.5 break-all">{selectedNode.label}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA]">Node Identifier</div>
                <div className="font-mono text-[11px] mt-0.5 break-all">{selectedNode.id}</div>
              </div>
              {impactInfo && (
                <div className="p-2.5 rounded-[6px] bg-[#EEF1ED] dark:bg-[#27332E]">
                  <div className="font-semibold">Change Impact Reach</div>
                  <div className="mt-0.5">
                    Impacted downstream nodes: <strong className="font-mono">{impactInfo.impacted_nodes?.length ?? 0}</strong>
                  </div>
                </div>
              )}
              <div>
                <div className="font-semibold mb-1.5">Connected Relationships ({connectedEdges.length})</div>
                <div className="space-y-1.5">
                  {connectedEdges.map((e: any) => (
                    <div key={e.id} className="p-2 rounded-[6px] border border-[#DFE4E0] dark:border-[#35433D] text-[11px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-semibold">{e.relation}</span>
                        <span className={e.origin === "ai_inferred" ? "text-[#C66A28]" : "text-[#247653]"}>
                          {e.origin === "ai_inferred" ? "AI-inferred" : "Observed"}
                        </span>
                      </div>
                      <div className="text-[#68736F] dark:text-[#A4B1AA] truncate mt-0.5">
                        {e.source} → {e.target}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
