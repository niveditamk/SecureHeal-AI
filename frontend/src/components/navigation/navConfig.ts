export interface SubNavItem {
  label: string;
  to: string;
  matchPrefixes?: string[];
}

export interface PrimaryNavSection {
  id: "overview" | "services" | "incidents" | "changes" | "recovery" | "insights";
  label: string;
  to: string;
  matchPaths: string[];
  subNav: SubNavItem[];
}

export const PRIMARY_NAV: PrimaryNavSection[] = [
  {
    id: "overview",
    label: "Overview",
    to: "/",
    matchPaths: ["/"],
    subNav: [],
  },
  {
    id: "services",
    label: "Services",
    to: "/applications",
    matchPaths: ["/applications", "/monitoring", "/digital-twin"],
    subNav: [
      { label: "Service Directory", to: "/applications", matchPrefixes: ["/applications"] },
      { label: "Live Monitoring", to: "/monitoring", matchPrefixes: ["/monitoring"] },
      { label: "Digital Twin", to: "/digital-twin", matchPrefixes: ["/digital-twin"] },
    ],
  },
  {
    id: "incidents",
    label: "Incidents",
    to: "/incidents",
    matchPaths: ["/incidents", "/root-causes", "/agents"],
    subNav: [
      { label: "All Incidents", to: "/incidents", matchPrefixes: ["/incidents"] },
      { label: "Assigned to Me", to: "/incidents?view=assigned" },
      { label: "Investigation", to: "/incidents?view=investigating" },
      { label: "Root Cause", to: "/root-causes", matchPrefixes: ["/root-causes"] },
      { label: "Agent Activity", to: "/agents", matchPrefixes: ["/agents"] },
      { label: "History", to: "/incidents?view=history" },
    ],
  },
  {
    id: "changes",
    label: "Changes",
    to: "/repairs",
    matchPaths: ["/repairs", "/candidates", "/verification", "/approvals"],
    subNav: [
      { label: "Proposed Repairs", to: "/repairs", matchPrefixes: ["/repairs"] },
      { label: "Candidate Comparison", to: "/candidates", matchPrefixes: ["/candidates"] },
      { label: "Verification", to: "/verification", matchPrefixes: ["/verification"] },
      { label: "Approval Queue", to: "/approvals", matchPrefixes: ["/approvals"] },
    ],
  },
  {
    id: "recovery",
    label: "Recovery",
    to: "/recovery",
    matchPaths: ["/recovery", "/deployments"],
    subNav: [
      { label: "Deployments", to: "/deployments", matchPrefixes: ["/deployments"] },
      { label: "Recovery & Rollback", to: "/recovery", matchPrefixes: ["/recovery"] },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    to: "/research",
    matchPaths: ["/research", "/knowledge-graph", "/knowledge", "/audit", "/notifications", "/users", "/settings"],
    subNav: [
      { label: "Analytics & Research", to: "/research", matchPrefixes: ["/research"] },
      { label: "Knowledge Graph", to: "/knowledge-graph", matchPrefixes: ["/knowledge-graph"] },
      { label: "Knowledge Memory", to: "/knowledge", matchPrefixes: ["/knowledge"] },
      { label: "Audit History", to: "/audit", matchPrefixes: ["/audit"] },
      { label: "Settings & Admin", to: "/settings", matchPrefixes: ["/settings", "/users", "/notifications"] },
    ],
  },
];

export interface CommandEntry {
  id: string;
  label: string;
  group: string;
  to: string;
  keywords: string;
}

export const COMMAND_ENTRIES: CommandEntry[] = [
  { id: "overview", label: "Operations Overview", group: "Workspace", to: "/", keywords: "home dashboard summary metrics" },
  { id: "apps", label: "Service Directory", group: "Services", to: "/applications", keywords: "applications services register health" },
  { id: "monitoring", label: "Live Monitoring Console", group: "Services", to: "/monitoring", keywords: "cpu ram latency throughput logs telemetry" },
  { id: "twin", label: "Digital Twin Comparison", group: "Services", to: "/digital-twin", keywords: "replica sandbox docker isolated testing" },
  { id: "incidents", label: "Incident Center", group: "Incidents", to: "/incidents", keywords: "issues failures alerts triage" },
  { id: "agents", label: "Six-Agent Execution Timeline", group: "Incidents", to: "/agents", keywords: "workflow pipeline langgraph stages" },
  { id: "rca", label: "Root Cause Analysis", group: "Incidents", to: "/root-causes", keywords: "diagnosis evidence cause" },
  { id: "repairs", label: "Repair Center (Code Review)", group: "Changes", to: "/repairs", keywords: "patch monaco diff review code" },
  { id: "candidates", label: "Candidate Comparison", group: "Changes", to: "/candidates", keywords: "ranking scoring patches" },
  { id: "verification", label: "Verification Center", group: "Changes", to: "/verification", keywords: "tests unit regression policy checks" },
  { id: "approvals", label: "Human Approval Queue", group: "Changes", to: "/approvals", keywords: "approve reject signoff review" },
  { id: "deployments", label: "Deployment History", group: "Recovery", to: "/deployments", keywords: "release rollout deploy" },
  { id: "recovery", label: "Recovery & Rollback Center", group: "Recovery", to: "/recovery", keywords: "restore snapshot rollback" },
  { id: "research", label: "Research & Analytics", group: "Insights", to: "/research", keywords: "experiments scenarios baseline precision recall f1" },
  { id: "kg", label: "Knowledge Graph", group: "Insights", to: "/knowledge-graph", keywords: "dependencies networkx topology" },
  { id: "memory", label: "Knowledge Memory", group: "Insights", to: "/knowledge", keywords: "rag historical incidents feedback" },
  { id: "audit", label: "Audit Logs", group: "Administration", to: "/audit", keywords: "compliance trail history" },
  { id: "notifications", label: "Notifications", group: "Administration", to: "/notifications", keywords: "alerts inbox messages" },
  { id: "users", label: "User Management", group: "Administration", to: "/users", keywords: "rbac roles accounts" },
  { id: "settings", label: "Workspace Settings", group: "Administration", to: "/settings", keywords: "providers models backup configuration" },
];

export function resolveBreadcrumbs(pathname: string, search: string): { label: string; to?: string }[] {
  const crumbs: { label: string; to?: string }[] = [{ label: "SecureHeal", to: "/" }];
  if (pathname === "/") {
    crumbs.push({ label: "Overview" });
    return crumbs;
  }
  if (pathname.startsWith("/incidents/")) {
    const incidentKey = pathname.replace("/incidents/", "");
    crumbs.push({ label: "Incidents", to: "/incidents" });
    crumbs.push({ label: incidentKey });
    return crumbs;
  }
  const section = PRIMARY_NAV.find((s) =>
    s.matchPaths.some((p) => p !== "/" && pathname.startsWith(p))
  );
  if (section) {
    crumbs.push({ label: section.label, to: section.to });
    const full = `${pathname}${search}`;
    const sub =
      section.subNav.find((n) => n.to === full) ||
      section.subNav.find((n) => n.to === pathname) ||
      section.subNav.find((n) => n.matchPrefixes?.some((p) => pathname.startsWith(p)));
    if (sub && sub.label !== section.label) {
      crumbs.push({ label: sub.label });
    }
    return crumbs;
  }
  const cmd = COMMAND_ENTRIES.find((c) => pathname.startsWith(c.to) && c.to !== "/");
  if (cmd) crumbs.push({ label: cmd.label });
  return crumbs;
}
