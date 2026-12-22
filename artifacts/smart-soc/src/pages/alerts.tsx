import { useState } from 'react';
import { motion } from 'framer-motion';
import { useLocation, Link } from 'wouter';
import { Search, Filter } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useGetAlerts, getGetAlertsQueryKey, GetAlertsSeverity, GetAlertsStatus } from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { StatusBadge } from '@/components/status-badge';
import { parseAlertDescription } from '@/lib/alert-description';
import { format } from 'date-fns';

export default function AlertsPage() {
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState<GetAlertsSeverity | 'all'>('all');
  const [status, setStatus] = useState<GetAlertsStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [, setLocation] = useLocation();

  const alertParams = {
    search: search || undefined,
    severity: severity !== 'all' ? severity : undefined,
    status: status !== 'all' ? status : undefined,
    page,
    limit: 20,
  };

  const { data, isLoading } = useGetAlerts(alertParams, {
    query: {
      queryKey: getGetAlertsQueryKey(alertParams),
      refetchInterval: 5000,
    },
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Alerts</h1>
        <p className="text-muted-foreground mt-1">
          {data?.total || 0} total alerts
        </p>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search alerts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                data-testid="input-search-alerts"
              />
            </div>
            <Select value={severity} onValueChange={(v) => setSeverity(v as GetAlertsSeverity | 'all')}>
              <SelectTrigger className="w-full md:w-40" data-testid="select-severity">
                <SelectValue placeholder="Severity" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severity</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => setStatus(v as GetAlertsStatus | 'all')}>
              <SelectTrigger className="w-full md:w-40" data-testid="select-status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
                <SelectItem value="escalated">Escalated</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">Loading alerts...</div>
          ) : data && data.data.length > 0 ? (
            <div className="space-y-2">
              {data.data.map((alert) => (
                <Link
                  key={alert.id}
                  href={`/alerts/${alert.id}`}
                  className="block p-4 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                  data-testid={`link-alert-${alert.id}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <SeverityBadge severity={alert.severity} />
                        <StatusBadge status={alert.status} />
                        <span className="text-xs bg-secondary px-2 py-0.5 rounded">
                          {alert.source}
                        </span>
                      </div>
                      <h3 className="font-semibold text-sm mb-1 truncate">{alert.title}</h3>
                      {alert.description && (() => {
                        const parsed = parseAlertDescription(alert.description);
                        return (
                          <div className="space-y-1 text-xs text-muted-foreground">
                            {parsed.summary && (
                              <p className="line-clamp-1 text-foreground/80">{parsed.summary}</p>
                            )}
                            {(parsed.riskLabel || parsed.reason) && (
                              <p className="line-clamp-1">
                                {parsed.riskLabel && (
                                  <span className="font-mono font-medium text-foreground/90">
                                    Risk: {parsed.riskLabel}
                                  </span>
                                )}
                                {parsed.riskLabel && parsed.reason ? ' • ' : ''}
                                {parsed.reason}
                              </p>
                            )}
                          </div>
                        );
                      })()}
                      <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                        {alert.srcIp && (
                          <span className="font-mono">
                            <span className="text-muted-foreground/70">Src:</span> {alert.srcIp}
                          </span>
                        )}
                        {alert.destIp && (
                          <span className="font-mono">
                            <span className="text-muted-foreground/70">Dst:</span> {alert.destIp}
                          </span>
                        )}
                        {alert.assigneeName && (
                          <span>
                            <span className="text-muted-foreground/70">Assigned:</span>{' '}
                            {alert.assigneeName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(alert.updatedAt || alert.createdAt), 'MMM dd, h:mm:ss a')}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No alerts found
            </div>
          )}

          {data && data.total > 20 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                data-testid="button-prev-page"
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {page} of {Math.ceil(data.total / 20)}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= Math.ceil(data.total / 20)}
                data-testid="button-next-page"
              >
                Next
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
