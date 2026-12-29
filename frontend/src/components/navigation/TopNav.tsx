import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { SecureHealLogo } from "../branding/SecureHealLogo";
import { PRIMARY_NAV, resolveBreadcrumbs } from "./navConfig";

interface TopNavProps {
  workspace: string;
  onWorkspaceChange: (w: string) => void;
  environment: string;
  onEnvironmentChange: (env: string) => void;
  onOpenSearch: () => void;
}

interface NotificationRow {
  id: number;
  title: string;
  message: string;
  severity: string;
  is_read: boolean;
  created_at: string;
}

export const TopNav: React.FC<TopNavProps> = ({
  workspace,
  onWorkspaceChange,
  environment,
  onEnvironmentChange,
  onOpenSearch,
}) => {
  const { user, darkMode, toggleDarkMode, logout, liveEvents } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const activeSection =
    PRIMARY_NAV.find((s) =>
      s.id === "overview"
        ? location.pathname === "/"
        : s.matchPaths.some((p) => location.pathname.startsWith(p))
    ) || PRIMARY_NAV[0];

  const breadcrumbs = resolveBreadcrumbs(location.pathname, location.search);

  const fetchNotifications = async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationRow[]; unread_count?: number }>(
        "/api/notifications"
      );
      const list = res.notifications || [];
      setNotifications(list);
      setUnreadCount(res.unread_count ?? list.filter((n) => !n.is_read).length);
    } catch {
      // ignore if notifications unavailable
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [liveEvents.length]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const markRead = async (id: number) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  return (
    <header className="sticky top-0 z-30">
      {/* Primary horizontal navigation bar (#173C35) */}
      <div className="bg-[#173C35] text-[#E9EFEB] border-b border-[#27332E]">
        <div className="max-w-[1600px] mx-auto px-4 lg:px-6 h-14 flex items-center justify-between gap-4">
          {/* LEFT: Logo + Workspace selector */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle workspace menu"
              className="lg:hidden p-1.5 rounded-[6px] text-[#E9EFEB] hover:bg-[#27332E]"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <Link to="/" className="shrink-0 focus:outline-none">
              <SecureHealLogo size={24} variant="on-dark" />
            </Link>

            <span className="hidden sm:inline-block h-4 w-px bg-[#35433D]" />

            <div className="hidden sm:flex items-center">
              <label htmlFor="workspace-select" className="sr-only">
                Workspace
              </label>
              <select
                id="workspace-select"
                value={workspace}
                onChange={(e) => onWorkspaceChange(e.target.value)}
                className="bg-[#202925] text-[#E9EFEB] border border-[#35433D] rounded-[6px] px-2.5 py-1 text-[12px] font-medium focus:outline-none focus:border-[#65B69D]"
              >
                <option value="Operations Studio">Operations Studio</option>
                <option value="Reliability Lab">Reliability Lab</option>
              </select>
            </div>
          </div>

          {/* CENTER: 6 Primary Sections */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
            {PRIMARY_NAV.map((item) => {
              const active = activeSection.id === item.id;
              return (
                <NavLink
                  key={item.id}
                  to={item.to}
                  className={`px-3 py-1.5 rounded-[6px] text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[#176B5B] text-[#FFFFFF]"
                      : "text-[#D2DDD7] hover:text-[#FFFFFF] hover:bg-[#202925]"
                  }`}
                >
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          {/* RIGHT: Search, Env selector, Notifications, Theme, User */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[6px] bg-[#202925] border border-[#35433D] text-[12px] text-[#D2DDD7] hover:text-[#FFFFFF] hover:border-[#65B69D] transition-colors"
              aria-label="Open command search (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] rounded bg-[#173C35] border border-[#35433D] text-[#A4B1AA]">
                Ctrl+K
              </kbd>
            </button>

            <div className="hidden md:block">
              <label htmlFor="env-select" className="sr-only">
                Environment
              </label>
              <select
                id="env-select"
                value={environment}
                onChange={(e) => onEnvironmentChange(e.target.value)}
                className="bg-[#202925] text-[#E9EFEB] border border-[#35433D] rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium focus:outline-none focus:border-[#65B69D]"
              >
                <option value="all">Env: All</option>
                <option value="local">Env: Local Demo</option>
                <option value="staging">Env: Staging</option>
              </select>
            </div>

            {/* Notifications popover */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-1.5 rounded-[6px] bg-[#202925] border border-[#35433D] text-[#D2DDD7] hover:text-[#FFFFFF]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C66A28] text-white text-[10px] font-semibold flex items-center justify-center">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-[8px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] text-[#242927] dark:text-[#E9EFEB] shadow-lg overflow-hidden z-40">
                  <div className="px-3.5 py-2.5 border-b border-[#DFE4E0] dark:border-[#35433D] flex items-center justify-between">
                    <span className="text-[13px] font-semibold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate("/notifications");
                      }}
                      className="text-[12px] font-medium text-[#176B5B] dark:text-[#65B69D] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
                        No notifications recorded.
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div
                          key={n.id}
                          className={`px-3.5 py-2.5 text-[12px] flex items-start justify-between gap-2 ${
                            n.is_read ? "opacity-75" : "bg-[#EEF1ED]/60 dark:bg-[#27332E]/50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{n.title}</div>
                            <div className="text-[#68736F] dark:text-[#A4B1AA] line-clamp-2 mt-0.5">
                              {n.message}
                            </div>
                          </div>
                          {!n.is_read && (
                            <button
                              type="button"
                              onClick={() => markRead(n.id)}
                              title="Mark as read"
                              className="p-1 rounded hover:bg-[#DFE4E0] dark:hover:bg-[#35433D] shrink-0"
                            >
                              <Check className="h-3.5 w-3.5 text-[#176B5B] dark:text-[#65B69D]" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="p-1.5 rounded-[6px] bg-[#202925] border border-[#35433D] text-[#D2DDD7] hover:text-[#FFFFFF]"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* User profile menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 pl-2 pr-2 py-1 rounded-[6px] bg-[#202925] border border-[#35433D] text-[12px] hover:border-[#65B69D]"
              >
                <span className="h-5 w-5 rounded-[4px] bg-[#176B5B] text-white font-semibold flex items-center justify-center text-[11px]">
                  {(user?.full_name || user?.username || "U").slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden xl:inline max-w-[110px] truncate text-[#E9EFEB] font-medium">
                  {user?.full_name || user?.username}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#A4B1AA]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-[8px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] text-[#242927] dark:text-[#E9EFEB] shadow-lg overflow-hidden z-40">
                  <div className="px-3.5 py-2.5 border-b border-[#DFE4E0] dark:border-[#35433D]">
                    <div className="text-[13px] font-semibold truncate">
                      {user?.full_name || user?.username}
                    </div>
                    <div className="text-[11px] text-[#68736F] dark:text-[#A4B1AA] truncate">
                      {user?.role} · {user?.email}
                    </div>
                  </div>
                  <div className="py-1 text-[13px]">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate("/settings");
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
                    >
                      <Settings className="h-4 w-4 text-[#68736F]" />
                      <span>Workspace Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate("/users");
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
                    >
                      <Users className="h-4 w-4 text-[#68736F]" />
                      <span>User Management</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate("/audit");
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2 hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
                    >
                      <ShieldCheck className="h-4 w-4 text-[#68736F]" />
                      <span>Audit Logs</span>
                    </button>
                  </div>
                  <div className="border-t border-[#DFE4E0] dark:border-[#35433D] py-1">
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await logout();
                        navigate("/login");
                      }}
                      className="w-full px-3.5 py-2 text-left text-[13px] flex items-center gap-2 text-[#B64040] hover:bg-[#B64040]/10"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Secondary Navigation + Breadcrumbs */}
      <div className="bg-[#FFFFFF] dark:bg-[#202925] border-b border-[#DFE4E0] dark:border-[#35433D]">
        <div className="max-w-[1600px] mx-auto px-4 lg:px-6 min-h-[42px] flex flex-wrap items-center justify-between gap-2 py-1">
          {activeSection.subNav.length > 0 ? (
            <nav aria-label="Section" className="flex items-center gap-1 overflow-x-auto">
              {activeSection.subNav.map((tab) => {
                const currentFull = `${location.pathname}${location.search}`;
                const isExact = currentFull === tab.to || (location.pathname === tab.to && !location.search);
                const isPrefix =
                  !tab.to.includes("?") &&
                  !location.search &&
                  tab.matchPrefixes?.some(
                    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
                  );
                const active = isExact || Boolean(isPrefix);
                return (
                  <Link
                    key={tab.to}
                    to={tab.to}
                    className={`px-2.5 py-1 rounded-[6px] text-[13px] font-medium whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? "bg-[#EEF1ED] dark:bg-[#27332E] text-[#176B5B] dark:text-[#65B69D]"
                        : "text-[#68736F] dark:text-[#A4B1AA] hover:text-[#242927] dark:hover:text-[#E9EFEB]"
                    }`}
                  >
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
          ) : (
            <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] font-medium">
              {workspace}
            </div>
          )}

          {/* Breadcrumb trail */}
          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-[12px] text-[#68736F] dark:text-[#A4B1AA]">
            {breadcrumbs.map((crumb, i) => (
              <React.Fragment key={`${crumb.label}-${i}`}>
                {i > 0 && <span className="text-[#DFE4E0] dark:text-[#35433D]">/</span>}
                {crumb.to && i < breadcrumbs.length - 1 ? (
                  <Link to={crumb.to} className="hover:text-[#242927] dark:hover:text-[#E9EFEB]">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-[#242927] dark:text-[#E9EFEB] font-medium">{crumb.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#FFFFFF] dark:bg-[#202925] border-b border-[#DFE4E0] dark:border-[#35433D] px-4 py-3 space-y-3 shadow-md">
          <div className="grid grid-cols-2 gap-1.5">
            {PRIMARY_NAV.map((item) => {
              const active = activeSection.id === item.id;
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`px-3 py-2 rounded-[6px] text-[13px] font-medium ${
                    active
                      ? "bg-[#176B5B] text-white"
                      : "bg-[#EEF1ED] dark:bg-[#27332E] text-[#242927] dark:text-[#E9EFEB]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          {activeSection.subNav.length > 0 && (
            <div className="pt-2 border-t border-[#DFE4E0] dark:border-[#35433D] flex flex-wrap gap-1.5">
              {activeSection.subNav.map((tab) => (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className="px-2.5 py-1 rounded-[6px] text-[12px] border border-[#DFE4E0] dark:border-[#35433D] text-[#242927] dark:text-[#E9EFEB]"
                >
                  {tab.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </header>
  );
};
