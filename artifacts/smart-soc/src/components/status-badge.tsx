import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type AlertStatus = 'open' | 'in_progress' | 'closed' | 'escalated';
type IncidentStatus = 'open' | 'investigating' | 'contained' | 'resolved' | 'closed';
type AssetStatus = 'online' | 'offline' | 'at_risk';

type Status = AlertStatus | IncidentStatus | AssetStatus;

interface StatusBadgeProps {
  status: Status;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const variants: Record<string, string> = {
    open: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    in_progress: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    investigating: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    contained: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30',
    resolved: 'bg-green-500/20 text-green-300 border-green-500/30',
    closed: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
    escalated: 'bg-red-500/20 text-red-300 border-red-500/30',
    online: 'bg-green-500/20 text-green-300 border-green-500/30',
    offline: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
    at_risk: 'bg-red-500/20 text-red-300 border-red-500/30',
  };

  const displayText = status.replace(/_/g, ' ');

  return (
    <Badge
      variant="outline"
      className={cn(
        'uppercase text-xs font-medium tracking-wide',
        variants[status] || 'bg-gray-500/20 text-gray-400 border-gray-500/30',
        className
      )}
      data-testid={`badge-status-${status}`}
    >
      {displayText}
    </Badge>
  );
}
