import React, { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FlaskConical,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Network,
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
} from "lucide-react";
import { apiRequest } from "../api/client";
import { useAuth } from "../context/AuthContext";

interface NavItem {
  path: string;
  label: string;
  icon: React.ReactNode;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operations",
    items: [
      { path: "/", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
      { path: "/applications", label: "Applications", icon: <Server className="h-4 w-4" /> },
      { path: "/monitoring", label: "Live Monitoring", icon: <Activity className="h-4 w-4" /> },
      { path: "/incidents", label: "Incident Center", icon: <AlertTriangle className="h-4 w-4" /> },
    ],
  },
  {
    title: "Multi-Agent Investigation",
    items: [
      { path: "/agents", label: "AI Agent Activity", icon: <Bot className="h-4 w-4" /> },
      { path: "/root-causes", label: "Root Cause Analysis", icon: <Search className="h-4 w-4" /> },
      { path: "/knowledge-graph", label: "Knowledge Graph", icon: <Network className="h-4 w-4" /> },
    ],
  },
  {
    title: "Repair & Verification",
    items: [
      { path: "/repairs", label: "Repair Center", icon: <Wrench className="h-4 w-4" /> },
      { path: "/candidates", label: "Candidate Comparison", icon: <GitCompare className="h-4 w-4" /> },
      { path: "/digital-twin", label: "Digital Twin", icon: <Cpu className="h-4 w-4" /> },
      { path: "/verification", label: "Verification Center", icon: <ShieldCheck className="h-4 w-4" /> },
    ],
  },
  {
    title: "Governance & Recovery",
    items: [
      { path: "/approvals", label: "Human Approval", icon: <CheckCircle2 className="h-4 w-4" /> },
      { path: "/deployments", label: "Deployments", icon: <Rocket className="h-4 w-4" /> },
      { path: "/recovery", label: "Recovery & Rollback", icon: <RotateCcw className="h-4 w-4" /> },
    ],
  },
  {
    title: "Knowledge & Research",
    items: [
      { path: "/knowledge", label: "Knowledge Memory", icon: <BookOpen className="h-4 w-4" /> },
      { path: "/research", label: "Research Analytics", icon: <FlaskConical className="h-4 w-4" /> },
    ],
  },
  {
    title: "Administration",
    items: [
      { path: "/audit", label: "Audit Logs", icon: <History className="h-4 w-4" /> },
      { path: "/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
      { path: "/users", label: "User Management", icon: <Users className="h-4 w-4" /> },
      { path: "/settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
    ],
  },
];

export const Layout: React.FC = () => {
  const { user, darkMode, toggleDarkMode, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    apiRequest<{ notifications: any[] }>("/api/notifications?unread_only=true")
      .then((d) => setUnreadCount(d.notifications?.length ?? 0))
      .catch(() => {});
  }, [location.pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/incidents?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const currentLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.path === location.pathname)?.label ||
    (location.pathname.startsWith("/incidents/") ? "Incident Details" : "SecureHeal-AI");

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          collapsed ? "w-16" : "w-64"
        } shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 transition-all duration-200 flex flex-col`}
      >
        <div className="h-14 px-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <Link to="/" className="flex items-center gap-2 font-semibold text-navy-800 dark:text-slate-100">
            <Shield className="h-5 w-5 text-teal-600 shrink-0" />
            {!collapsed && <span className="text-sm tracking-tight">SecureHeal-AI</span>}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              {!collapsed && (
                <div className="px-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = location.pathname === item.path;
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      title={item.label}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors ${
                        active
                          ? "bg-navy-700 text-white dark:bg-teal-700"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      }`}
                    >
                      {item.icon}
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/" className="hover:text-slate-900 dark:hover:text-slate-200">
              SecureHeal-AI
            </Link>
            <span>/</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">{currentLabel}</span>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-72">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search incidents, CWEs, services..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </form>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-600" />
              )}
            </Link>
            <button
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              <div className="text-right hidden sm:block">
                <div className="text-xs font-medium">{user?.username}</div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">{user?.role}</div>
              </div>
              <button
                onClick={logout}
                title="Sign out"
                className="p-2 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-red-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
