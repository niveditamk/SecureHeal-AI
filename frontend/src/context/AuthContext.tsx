import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, getStoredToken, setStoredToken, subscribeEvents } from "../api/client";

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  full_name: string;
  role: "Administrator" | "Developer" | "Reviewer" | "Researcher" | "Read-only Viewer";
  is_active: boolean;
}

export interface LiveEventItem {
  id?: number;
  type: string;
  payload: any;
  timestamp?: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  darkMode: boolean;
  liveEvents: LiveEventItem[];
  toggleDarkMode: () => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(getStoredToken());
  const [loading, setLoading] = useState<boolean>(true);
  const [darkMode, setDarkMode] = useState<boolean>(
    () => localStorage.getItem("secureheal_theme") === "dark"
  );
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
      localStorage.setItem("secureheal_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("secureheal_theme", "light");
    }
  }, [darkMode]);

  const refreshUser = async () => {
    const current = getStoredToken();
    if (!current) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{ user: UserProfile }>("/api/auth/me");
      setUser(data.user);
      setToken(current);
    } catch {
      setStoredToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  useEffect(() => {
    if (!user || !token) return;
    const unsub = subscribeEvents((evt) => {
      setLiveEvents((prev) => [evt, ...prev].slice(0, 100));
    });
    return unsub;
  }, [user, token]);

  const login = async (username: string, password: string) => {
    const res = await apiRequest<{ access_token: string; user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setStoredToken(res.access_token);
    setToken(res.access_token);
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore if token already expired
    }
    setStoredToken(null);
    setToken(null);
    setUser(null);
  };

  const toggleDarkMode = () => setDarkMode((d) => !d);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        darkMode,
        liveEvents,
        toggleDarkMode,
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
