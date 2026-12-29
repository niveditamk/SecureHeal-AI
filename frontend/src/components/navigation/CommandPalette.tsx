import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Command, Search, X } from "lucide-react";
import { apiRequest } from "../../api/client";
import { COMMAND_ENTRIES, CommandEntry } from "./navConfig";

interface Props {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  label: string;
  sublabel?: string;
  group: string;
  to: string;
}

export const CommandPalette: React.FC<Props> = ({ open, onClose }) => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dynamicHits, setDynamicHits] = useState<SearchHit[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setSelectedIndex(0);
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setDynamicHits([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const [appsRes, incRes] = await Promise.allSettled([
          apiRequest<{ applications: any[] }>("/api/applications"),
          apiRequest<{ incidents: any[] }>(`/api/incidents?search=${encodeURIComponent(query.trim())}&page_size=5`),
        ]);
        if (!active) return;
        const hits: SearchHit[] = [];
        if (appsRes.status === "fulfilled") {
          const q = query.trim().toLowerCase();
          (appsRes.value.applications || [])
            .filter(
              (a) =>
                a.name?.toLowerCase().includes(q) ||
                a.framework?.toLowerCase().includes(q) ||
                a.language?.toLowerCase().includes(q)
            )
            .slice(0, 4)
            .forEach((a) => {
              hits.push({
                id: `app-${a.id}`,
                label: a.name,
                sublabel: `${a.language} / ${a.framework} (${a.status})`,
                group: "Services",
                to: `/applications?app=${encodeURIComponent(a.id)}`,
              });
            });
        }
        if (incRes.status === "fulfilled") {
          (incRes.value.incidents || []).slice(0, 5).forEach((inc) => {
            hits.push({
              id: `inc-${inc.incident_key}`,
              label: `${inc.incident_key} — ${inc.title}`,
              sublabel: `${inc.severity} · ${inc.status}`,
              group: "Incidents",
              to: `/incidents/${encodeURIComponent(inc.incident_key)}`,
            });
          });
        }
        setDynamicHits(hits);
      } catch {
        // fallback cleanly to static navigation entries
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const items: SearchHit[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const staticMatches = COMMAND_ENTRIES.filter(
      (c: CommandEntry) =>
        !q ||
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.keywords.toLowerCase().includes(q)
    ).map((c) => ({
      id: c.id,
      label: c.label,
      group: c.group,
      to: c.to,
    }));
    return [...dynamicHits, ...staticMatches].slice(0, 12);
  }, [dynamicHits, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [items.length, query]);

  if (!open) return null;

  const handleSelect = (hit: SearchHit) => {
    navigate(hit.to);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter" && items[selectedIndex]) {
      e.preventDefault();
      handleSelect(items[selectedIndex]);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
      className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-[10px] border border-[#DFE4E0] dark:border-[#35433D] bg-[#FFFFFF] dark:bg-[#202925] shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#DFE4E0] dark:border-[#35433D]">
          <Search className="h-4 w-4 text-[#68736F] dark:text-[#A4B1AA] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to workspace page, service, or incident ID..."
            className="w-full bg-transparent text-[14px] text-[#242927] dark:text-[#E9EFEB] placeholder-[#68736F] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 rounded-[6px] text-[#68736F] hover:bg-[#EEF1ED] dark:hover:bg-[#27332E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#EEF1ED] dark:divide-[#27332E]">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[#68736F] dark:text-[#A4B1AA]">
              No matching views, services, or incidents found.
            </div>
          ) : (
            items.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors duration-100 ${
                    active
                      ? "bg-[#EEF1ED] dark:bg-[#27332E]"
                      : "hover:bg-[#F7F7F3] dark:hover:bg-[#27332E]/60"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#242927] dark:text-[#E9EFEB] truncate">
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="text-[12px] text-[#68736F] dark:text-[#A4B1AA] truncate">
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-[6px] bg-[#F7F7F3] dark:bg-[#161D1B] border border-[#DFE4E0] dark:border-[#35433D] text-[#68736F] dark:text-[#A4B1AA]">
                      {item.group}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#68736F]" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#DFE4E0] dark:border-[#35433D] bg-[#F7F7F3] dark:bg-[#161D1B] flex items-center justify-between text-[11px] text-[#68736F] dark:text-[#A4B1AA]">
          <span className="inline-flex items-center gap-1">
            <Command className="h-3 w-3" /> Navigate with Up / Down and Enter
          </span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
};
