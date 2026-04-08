import { Calendar, Bell, Wallet } from "lucide-react";

export default function Header() {
  return (
    <header className="h-14 border-b border-border bg-card flex items-center justify-between px-6">
      {/* Left: Game info */}
      <div className="flex items-center gap-6">
        <div className="flex items-center gap-2 text-sm">
          <Calendar className="w-4 h-4 text-muted-foreground" />
          <span className="text-foreground font-medium">1 July 2024</span>
        </div>
        <div className="text-sm text-muted-foreground">
          <span className="text-foreground font-medium">Unemployed</span>
        </div>
      </div>

      {/* Right: Budget + notifications */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2 text-sm">
          <Wallet className="w-4 h-4 text-muted-foreground" />
          <span className="text-foreground">$5,000</span>
        </div>
        <button className="relative p-2 rounded-md hover:bg-muted text-muted-foreground">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1 right-1 w-2 h-2 bg-accent rounded-full" />
        </button>
      </div>
    </header>
  );
}
