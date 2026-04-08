import { useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";
import Dashboard from "../dashboard/Dashboard";

export default function AppLayout() {
  const [activeSection, setActiveSection] = useState("dashboard");

  return (
    <div className="h-full flex">
      <Sidebar activeSection={activeSection} onNavigate={setActiveSection} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 overflow-auto p-6">
          {activeSection === "dashboard" && <Dashboard />}
          {activeSection !== "dashboard" && (
            <div className="flex items-center justify-center h-full">
              <p className="text-muted-foreground text-sm capitalize">
                {activeSection} — coming soon
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
