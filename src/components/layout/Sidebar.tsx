import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Search,
  Dumbbell,
  ArrowLeftRight,
  Briefcase,
  Settings,
  ChevronLeft,
  ChevronRight,
  Shield,
} from "lucide-react";
import { getAppVersion } from "../../hooks/useTauri";
import { cn } from "../../lib/utils";

const navItems = [
  { icon: LayoutDashboard, label: "Dashboard", id: "dashboard" },
  { icon: Calendar, label: "Calendar", id: "calendar" },
  { icon: Users, label: "Players", id: "players" },
  { icon: Search, label: "Scouting", id: "scouting" },
  { icon: Dumbbell, label: "Training", id: "training" },
  { icon: ArrowLeftRight, label: "Transfers", id: "transfers" },
  { icon: Briefcase, label: "Career", id: "career" },
  { icon: Settings, label: "Settings", id: "settings" },
];

interface SidebarProps {
  activeSection: string;
  onNavigate: (section: string) => void;
}

export default function Sidebar({ activeSection, onNavigate }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [version, setVersion] = useState("");

  useEffect(() => {
    getAppVersion().then(setVersion).catch(() => setVersion("?"));
  }, []);

  return (
    <aside
      className={cn(
        "h-full flex flex-col bg-sidebar border-r border-border transition-all duration-200",
        collapsed ? "w-16" : "w-56"
      )}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 h-14 border-b border-border">
        <Shield className="w-6 h-6 text-accent shrink-0" />
        {!collapsed && (
          <span className="font-bold text-sm text-foreground truncate">
            Youth Director
          </span>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-2 space-y-0.5 px-2">
        {navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
              activeSection === item.id
                ? "bg-sidebar-accent text-accent"
                : "text-sidebar-foreground hover:bg-sidebar-accent/50"
            )}
          >
            <item.icon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{item.label}</span>}
          </button>
        ))}
      </nav>

      {/* Footer */}
      <div className="border-t border-border px-3 py-2 flex items-center justify-between">
        {!collapsed && (
          <span className="text-xs text-muted-foreground">v{version}</span>
        )}
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-1 rounded hover:bg-sidebar-accent text-muted-foreground"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronLeft className="w-4 h-4" />
          )}
        </button>
      </div>
    </aside>
  );
}
