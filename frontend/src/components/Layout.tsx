import React, { useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  Command,
  Cpu,
  FlaskConical,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Network,
  Radio,
  Rocket,
  RotateCcw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

interface NavPage {
  path: string;
  label: string;
  icon: React.ReactNode;
}

interface Pillar {
  id: string;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  pages: NavPage[];
}

const PILLARS: Pillar[] = [
  {
    id: "command",
    label: "Command & Telemetry",
    shortLabel: "Command",
    icon: <LayoutDashboard className="h-5 w-5" />,
    pages: [
      { path: "/", label: "Overview", icon: <LayoutDashboard className="h-3.5 w-3.5" /> },
      { path: "/applications", label: "Applications", icon: <Server className="h-3.5 w-3.5" /> },
      { path: "/monitoring", label: "Live Monitoring", icon: <Activity className="h-3.5 w-3.5" /> },
      { path: "/incidents", label: "Incident Center", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: "investigation",
    label: "Multi-Agent Investigation",
    shortLabel: "Agents",
    icon: <Bot className="h-5 w-5" />,
    pages: [
      { path: "/agents", label: "AI Agent Activity", icon: <Bot className="h-3.5 w-3.5" /> },
      { path: "/root-causes", label: "Root Cause Analysis", icon: <Search className="h-3.5 w-3.5" /> },
      { path: "/knowledge-graph", label: "Knowledge Graph", icon: <Network className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: "repair",
    label: "Repair & Verification",
    shortLabel: "Verify",
    icon: <Wrench className="h-5 w-5" />,
    pages: [
      { path: "/repairs", label: "Repair Center", icon: <Wrench className="h-3.5 w-3.5" /> },
      { path: "/candidates", label: "Candidate Comparison", icon: <GitCompare className="h-3.5 w-3.5" /> },
      { path: "/digital-twin", label: "Digital Twin", icon: <Cpu className="h-3.5 w-3.5" /> },
      { path: "/verification", label: "Verification Center", icon: <ShieldCheck className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: "governance",
    label: "Governance & Recovery",
    shortLabel: "Govern",
    icon: <CheckCircle2 className="h-5 w-5" />,
    pages: [
      { path: "/approvals", label: "Human Approval", icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
      { path: "/deployments", label: "Deployments", icon: <Rocket className="h-3.5 w-3.5" /> },
      { path: "/recovery", label: "Recovery & Rollback", icon: <RotateCcw className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: "research",
    label: "Knowledge & Research",
    shortLabel: "Lab",
    icon: <FlaskConical className="h-5 w-5" />,
    pages: [
      { path: "/knowledge", label: "Knowledge Memory", icon: <BookOpen className="h-3.5 w-3.5" /> },
      { path: "/research", label: "Research Analytics", icon: <FlaskConical className="h-3.5 w-3.5" /> },
    ],
  },
  {
    id: "admin",
    label: "Audit & System",
    shortLabel: "System",
    icon: <Settings className="h-5 w-5" />,
    pages: [
      { path: "/audit", label: "Audit Logs", icon: <History className="h-3.5 w-3.5" /> },
      { path: "/notifications", label: "Notifications", icon: <Bell className="h-3.5 w-3.5" /> },
      { path: "/users", label: "User Management", icon: <Users className="h-3.5 w-3.5" /> },
      { path: "/settings", label: "Settings", icon: <Settings className="h-3.5 w-3.5" /> },
    ],
  },
];

export const Layout: React.FC = () => {
  const { user, darkMode, toggleDarkMode, logout, liveEvents } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const location = useLocation();
  const navigate = useNavigate();

  const activePillar = useMemo(() => {
    if (location.pathname.startsWith("/incidents/")) return PILLARS[0];
    return (
      PILLARS.find((p) => p.pages.some((pg) => pg.path === location.pathname)) || PILLARS[0]
    );
  }, [location.pathname]);

  const allPages = useMemo(() => PILLARS.flatMap((p) => p.pages), []);
  const filteredPages = useMemo(
    () =>
      allPages.filter((p) =>
        p.label.toLowerCase().includes(paletteQuery.trim().toLowerCase())
      ),
    [allPages, paletteQuery]
  );

  useEffect(() => {
    apiRequest<{ notifications: any[] }>("/api/notifications?unread_only=true")
      .then((d) => setUnreadCount(d.notifications?.length ?? 0))
      .catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-screen flex bg-[#f6f7f4] dark:bg-[#0b111a] text-stone-900 dark:text-slate-100">
      {/* Ultra-Slim Left Domain Rail */}
      <aside className="w-[72px] shrink-0 border-r border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0f1722] flex flex-col items-center py-3 justify-between">
        <div className="flex flex-col items-center gap-4 w-full px-1.5">
          <Link
            to="/"
            title="SecureHeal-AI Workbench"
            className="h-10 w-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-sm"
          >
            <Shield className="h-5 w-5" />
          </Link>

          <nav className="flex flex-col gap-1.5 w-full">
            {PILLARS.map((pillar) => {
              const isActive = pillar.id === activePillar.id;
              return (
                <button
                  key={pillar.id}
                  onClick={() => navigate(pillar.pages[0].path)}
                  title={pillar.label}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl text-[10px] font-medium transition-all ${
                    isActive
                      ? "bg-stone-900 text-white dark:bg-teal-600 dark:text-white shadow-sm"
                      : "text-stone-500 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {pillar.icon}
                  <span className="leading-none">{pillar.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            onClick={toggleDarkMode}
            title="Toggle Blueprint / Obsidian Theme"
            className="p-2.5 rounded-xl border border-stone-200 dark:border-slate-700 text-stone-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            onClick={logout}
            title="Sign out"
            className="p-2.5 rounded-xl text-stone-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Main Engineering Deck */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Strip + Horizontal Sub-Navigation Tabs */}
        <header className="border-b border-stone-200 dark:border-slate-800 bg-white/90 dark:bg-[#0f1722]/90 backdrop-blur">
          <div className="h-13 px-6 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold tracking-tight">SecureHeal-AI</span>
              <span className="hidden sm:inline-block text-stone-300 dark:text-slate-700">/</span>
              <span className="hidden sm:inline-block text-xs font-medium text-stone-500 dark:text-slate-400">
                {activePillar.label}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-xs text-stone-500 dark:text-slate-400 hover:border-teal-600"
              >
                <Command className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Quick Jump</span>
                <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
                  Ctrl+K
                </kbd>
              </button>

              <div
                title="Real-time SSE Event Stream"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-mono text-emerald-700 dark:text-emerald-300"
              >
                <Radio className="h-3 w-3 animate-pulse" />
                <span>SSE:{liveEvents.length}</span>
              </div>

              <Link
                to="/notifications"
                className="relative p-2 rounded-lg border border-stone-200 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] flex items-center justify-center font-mono">
                    {unreadCount}
                  </span>
                )}
              </Link>

              <div className="pl-2 border-l border-stone-200 dark:border-slate-700 text-right hidden sm:block">
                <div className="text-xs font-semibold leading-tight">{user?.username}</div>
                <div className="text-[10px] font-mono text-teal-700 dark:text-teal-400">{user?.role}</div>
              </div>
            </div>
          </div>

          {/* Horizontal Pillar Sub-Navigation Tabs */}
          <div className="px-6 flex items-center gap-1 overflow-x-auto border-t border-stone-100 dark:border-slate-800/80">
            {activePillar.pages.map((pg) => {
              const active = location.pathname === pg.path;
              return (
                <Link
                  key={pg.path}
                  to={pg.path}
                  className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors ${
                    active
                      ? "border-teal-600 text-teal-700 dark:text-teal-300"
                      : "border-transparent text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-slate-200"
                  }`}
                >
                  {pg.icon}
                  <span>{pg.label}</span>
                </Link>
              );
            })}
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto blueprint-grid">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Ctrl+K Command Palette */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-start justify-center pt-24 px-4">
          <div className="w-full max-w-lg rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-stone-200 dark:border-slate-800">
              <Search className="h-4 w-4 text-stone-400" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Jump to any of the 22 SecureHeal-AI views..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-stone-400 hover:text-stone-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-0.5">
              {filteredPages.map((pg) => (
                <button
                  key={pg.path}
                  onClick={() => {
                    navigate(pg.path);
                    setPaletteOpen(false);
                    setPaletteQuery("");
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs hover:bg-stone-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="flex items-center gap-2 font-medium">
                    {pg.icon}
                    {pg.label}
                  </span>
                  <span className="font-mono text-[10px] text-stone-400">{pg.path}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
