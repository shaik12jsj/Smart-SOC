import { useState } from 'react';
import {
  Search,
  Bell,
  LogOut,
  ShieldAlert,
  AlertTriangle,
  Info,
  CheckCheck,
  ExternalLink,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/auth-context';
import { useLocation } from 'wouter';
import { useLogout, useGetAlerts } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'smartsoc_read_alert_ids';

export function AppHeader() {
  const { user, token, logout: logoutContext } = useAuth();
  const [, setLocation] = useLocation();
  const logoutMutation = useLogout();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');

  // Read alert tracking
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const { data: alertsData } = useGetAlerts(
    { limit: 8 },
    {
      query: {
        refetchInterval: 15000,
      },
    },
  );

  const alerts: any[] = (alertsData as any)?.data || (alertsData as any)?.alerts || [];
  const unreadAlerts = alerts.filter((a) => !readIds.includes(String(a.id)));
  const unreadCount = unreadAlerts.length;

  const markAllAsRead = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const allIds = Array.from(new Set([...readIds, ...alerts.map((a) => String(a.id))]));
    setReadIds(allIds);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allIds));
    } catch {
      // ignore storage error
    }
    toast.success('All notifications marked as read');
  };

  const handleAlertClick = (alertId: string | number) => {
    const idStr = String(alertId);
    if (!readIds.includes(idStr)) {
      const updated = [...readIds, idStr];
      setReadIds(updated);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
    }
    setLocation('/alerts');
  };

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => {
        logoutContext();
        setLocation('/login');
        toast.success('Logged out successfully');
      },
      onError: () => {
        logoutContext();
        setLocation('/login');
      },
    });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setLocation('/alerts');
    }
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  const roleColors = {
    admin: 'bg-red-500/20 text-red-300 border-red-500/30',
    manager: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    analyst: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  };

  const getSeverityBadge = (severity: string = 'info') => {
    switch (severity.toLowerCase()) {
      case 'critical':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30">
            <ShieldAlert className="w-3 h-3" /> Critical
          </span>
        );
      case 'high':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30">
            <AlertTriangle className="w-3 h-3" /> High
          </span>
        );
      case 'medium':
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3" /> Medium
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30">
            <Info className="w-3 h-3" /> Info
          </span>
        );
    }
  };

  return (
    <header
      className="h-16 border-b border-border bg-card flex items-center justify-between px-6 gap-4"
      data-testid="header"
    >
      <div className="flex-1 max-w-xl">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search alerts, incidents, assets... (Press Enter)"
            className="pl-9 bg-background"
            data-testid="input-global-search"
          />
        </form>
      </div>

      <div className="flex items-center gap-3">
        {/* WORKING INTERACTIVE NOTIFICATION CENTER */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative hover:bg-accent"
              data-testid="button-notifications"
            >
              <Bell className="w-5 h-5 text-foreground" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white shadow-sm ring-2 ring-card animate-pulse">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full" />
              )}
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent
            align="end"
            className="w-80 sm:w-96 p-0 bg-card border-border shadow-2xl rounded-xl overflow-hidden"
          >
            <div className="p-3 bg-muted/40 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Security Notifications
                </span>
                {unreadCount > 0 ? (
                  <Badge variant="destructive" className="text-[10px] h-5 px-1.5">
                    {unreadCount} unread
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] h-5 px-1.5 text-emerald-400 border-emerald-500/30">
                    All caught up
                  </Badge>
                )}
              </div>
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={markAllAsRead}
                  className="h-7 text-xs text-muted-foreground hover:text-foreground gap-1 px-2"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                </Button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-border/50">
              {alerts.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  <Bell className="w-8 h-8 mx-auto mb-2 text-muted-foreground/40" />
                  No security alerts observed. System healthy.
                </div>
              ) : (
                alerts.map((alert) => {
                  const idStr = String(alert.id);
                  const isUnread = !readIds.includes(idStr);
                  const alertTime = alert.createdAt || alert.timestamp;
                  let relTime = '';
                  try {
                    relTime = alertTime
                      ? formatDistanceToNow(new Date(alertTime), { addSuffix: true })
                      : 'recently';
                  } catch {
                    relTime = 'recently';
                  }

                  const source = alert.srcIp || alert.sourceIp || '192.168.56.106';
                  const destination = alert.destIp || alert.destinationIp;

                  return (
                    <div
                      key={alert.id}
                      onClick={() => handleAlertClick(alert.id)}
                      className={`p-3 text-left transition-colors cursor-pointer hover:bg-muted/50 flex items-start gap-3 ${
                        isUnread ? 'bg-primary/5' : ''
                      }`}
                    >
                      <div className="mt-0.5">
                        {getSeverityBadge(alert.severity)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-xs font-medium truncate ${isUnread ? 'text-foreground font-semibold' : 'text-muted-foreground'}`}>
                          {alert.title}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5 font-mono">
                          Src: {source} {destination ? `→ Dest: ${destination}` : ''}
                        </p>
                        <p className="text-[10px] text-muted-foreground/80 mt-1">
                          {relTime}
                        </p>
                      </div>
                      {isUnread && (
                        <span className="w-2 h-2 rounded-full bg-red-500 mt-1 shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-2.5 bg-muted/30 border-t border-border flex items-center justify-between text-xs">
              <span className="text-[11px] text-muted-foreground">
                Suricata IDS & Wazuh EDR
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLocation('/alerts')}
                className="h-7 text-xs text-primary hover:text-primary/80 gap-1 px-2 font-medium"
              >
                View Incident Hub <ExternalLink className="w-3 h-3" />
              </Button>
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex items-center gap-2 hover:bg-accent"
              data-testid="button-user-menu"
            >
              <Avatar className="w-8 h-8">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col items-start">
                <span className="text-sm font-medium">{user?.name}</span>
                {user?.role && (
                  <Badge
                    variant="outline"
                    className={`text-xs uppercase ${roleColors[user.role]}`}
                  >
                    {user.role}
                  </Badge>
                )}
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>My Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setLocation('/settings')}>
              <span>Settings</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} data-testid="button-logout">
              <LogOut className="w-4 h-4 mr-2" />
              <span>Logout</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
