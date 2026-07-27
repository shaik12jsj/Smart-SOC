import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Severity = 'critical' | 'high' | 'medium' | 'low';

interface SeverityBadgeProps {
  severity: Severity;
  className?: string;
}

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const variants = {
    critical: 'bg-red-600 text-white border-red-700',
    high: 'bg-amber-600 text-white border-amber-700',
    medium: 'bg-yellow-600 text-gray-900 border-yellow-700',
    low: 'bg-blue-600 text-white border-blue-700',
  };

  return (
    <Badge
      variant="outline"
      className={cn(
        'uppercase text-xs font-semibold tracking-wide',
        variants[severity],
        className
      )}
      data-testid={`badge-severity-${severity}`}
    >
      {severity}
    </Badge>
  );
}
