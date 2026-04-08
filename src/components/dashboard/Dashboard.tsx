import { Inbox, Zap, CalendarDays, Users } from "lucide-react";

interface DashboardCardProps {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}

function DashboardCard({ title, icon: Icon, children }: DashboardCardProps) {
  return (
    <div className="bg-card border border-border rounded-lg p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="w-4 h-4 text-accent" />
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      {children}
    </div>
  );
}

export default function Dashboard() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-foreground">Dashboard</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <DashboardCard title="Inbox" icon={Inbox}>
          <p className="text-sm text-muted-foreground">No new messages</p>
        </DashboardCard>

        <DashboardCard title="Quick Actions" icon={Zap}>
          <div className="space-y-2">
            <button className="w-full text-left text-sm px-3 py-2 rounded-md bg-muted hover:bg-sidebar-accent transition-colors text-foreground">
              Study for License
            </button>
            <button className="w-full text-left text-sm px-3 py-2 rounded-md bg-muted hover:bg-sidebar-accent transition-colors text-foreground">
              Browse Job Board
            </button>
          </div>
        </DashboardCard>

        <DashboardCard title="Next Events" icon={CalendarDays}>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between text-muted-foreground">
              <span>UEFA C Course starts</span>
              <span className="text-foreground">15 Jul</span>
            </li>
            <li className="flex justify-between text-muted-foreground">
              <span>Transfer window closes</span>
              <span className="text-foreground">31 Aug</span>
            </li>
          </ul>
        </DashboardCard>

        <DashboardCard title="Academy Overview" icon={Users}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground">Club</p>
              <p className="text-foreground font-medium">—</p>
            </div>
            <div>
              <p className="text-muted-foreground">Category</p>
              <p className="text-foreground font-medium">—</p>
            </div>
            <div>
              <p className="text-muted-foreground">Players</p>
              <p className="text-foreground font-medium">0</p>
            </div>
            <div>
              <p className="text-muted-foreground">Staff</p>
              <p className="text-foreground font-medium">0</p>
            </div>
          </div>
        </DashboardCard>
      </div>
    </div>
  );
}
