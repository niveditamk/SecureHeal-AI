import React, { createContext, useContext, useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { CommandPalette } from "../navigation/CommandPalette";
import { TopNav } from "../navigation/TopNav";

interface StudioContextValue {
  workspace: string;
  environment: string;
  setWorkspace: (w: string) => void;
  setEnvironment: (env: string) => void;
}

const StudioContext = createContext<StudioContextValue>({
  workspace: "Operations Studio",
  environment: "all",
  setWorkspace: () => {},
  setEnvironment: () => {},
});

export const useStudio = () => useContext(StudioContext);

export const StudioLayout: React.FC = () => {
  const [workspace, setWorkspace] = useState("Operations Studio");
  const [environment, setEnvironment] = useState("all");
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <StudioContext.Provider value={{ workspace, environment, setWorkspace, setEnvironment }}>
      <div className="min-h-screen flex flex-col bg-[#F7F7F3] dark:bg-[#161D1B] text-[#242927] dark:text-[#E9EFEB]">
        <TopNav
          workspace={workspace}
          onWorkspaceChange={setWorkspace}
          environment={environment}
          onEnvironmentChange={setEnvironment}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 lg:px-6 py-5">
          <Outlet />
        </main>

        <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      </div>
    </StudioContext.Provider>
  );
};
