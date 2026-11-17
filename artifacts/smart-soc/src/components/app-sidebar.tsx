import { Link, useRoute } from 'wouter';
import {
  LayoutDashboard,
  AlertTriangle,
  ShieldAlert,
  Server,
  Cpu,
  Crosshair,
  Sparkles,
  Zap,
  FileText,
  Users,
  Settings,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/auth-context';
import { useSidebar } from '@/contexts/sidebar-context';
import { useGetAlerts, useGetIncidents } from '@workspace/api-client-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface NavItem {
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  adminOnly?: boolean;
}

// Each nav item must be its own component so useRoute is called at the top level
function NavLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const href = item.path === '/dashboard' ? '/' : item.path;
  const [isActive] = useRoute(item.path === '/dashboard' ? '/' : item.path);
  const Icon = item.icon;

  return (
    <li>
      <Link
        href={href}
        className={cn(
          'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
          'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
          isActive
            ? 'bg-sidebar-accent text-sidebar-accent-foreground border-l-2 border-primary'
            : 'text-sidebar-foreground'
        )}
        data-testid={`link-nav-${item.path.replace(/\//g, '-')}`}
      >
        <Icon className={cn('flex-shrink-0', collapsed ? 'w-5 h-5' : 'w-4 h-4')} />
        {!collapsed && (
          <>
            <span className="flex-1">{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <Badge
                variant="secondary"
                className="ml-auto bg-primary text-primary-foreground text-xs px-1.5 py-0"
              >
                {item.badge}
              </Badge>
            )}
          </>
        )}
      </Link>
    </li>
  );
}

export function AppSidebar() {
  const { collapsed, setCollapsed } = useSidebar();
  const { user } = useAuth();

  const { data: alertsData } = useGetAlerts({ status: 'open' });
  const { data: incidentsData } = useGetIncidents({ status: 'open' });

  const openAlertsCount = alertsData?.total || 0;
  const activeIncidentsCount = incidentsData?.total || 0;

  const navItems: NavItem[] = [
    { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Alerts', path: '/alerts', icon: AlertTriangle, badge: openAlertsCount },
    { label: 'Incidents', path: '/incidents', icon: ShieldAlert, badge: activeIncidentsCount },
    { label: 'Assets', path: '/assets', icon: Server },
    { label: 'IoT Devices', path: '/iot-devices', icon: Cpu },
    { label: 'Threat Intel', path: '/threat-intel', icon: Crosshair },
    { label: 'AI Assistant', path: '/ai-assistant', icon: Sparkles },
    { label: 'Response', path: '/response', icon: Zap },
    { label: 'Reports', path: '/reports', icon: FileText },
    { label: 'Users', path: '/users', icon: Users, adminOnly: true },
    { label: 'Settings', path: '/settings', icon: Settings },
  ];

  const filteredItems = navItems.filter((item) =>
    item.adminOnly ? user?.role === 'admin' : true
  );

  return (
    <aside
      className={cn(
        'fixed left-0 top-0 h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-200 z-40',
        collapsed ? 'w-16' : 'w-60'
      )}
      data-testid="sidebar"
    >
      <div className="h-16 flex items-center justify-between px-3 border-b border-sidebar-border gap-2">
        {!collapsed ? (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0 shadow-sm border border-primary/25">
              <img src="/favicon.png" alt="SmartSOC Logo" className="w-full h-full object-cover" />
            </div>
            <span className="font-bold text-base tracking-tight truncate text-foreground">Smart SOC</span>
          </div>
        ) : (
          <button
            type="button"
            className="w-8 h-8 rounded-lg overflow-hidden flex-shrink-0 shadow-sm border border-primary/25 cursor-pointer mx-auto hover:opacity-90 transition-opacity"
            onClick={() => setCollapsed(false)}
            title="Expand SmartSOC Sidebar"
          >
            <img src="/favicon.png" alt="SmartSOC Logo" className="w-full h-full object-cover" />
          </button>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setCollapsed(!collapsed)}
          className={cn('hover:bg-sidebar-accent h-7 w-7 flex-shrink-0', collapsed && 'hidden')}
          data-testid="button-toggle-sidebar"
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-2">
          {filteredItems.map((item) => (
            <NavLink key={item.path} item={item} collapsed={collapsed} />
          ))}
        </ul>
      </nav>
    </aside>
  );
}
