import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, Link } from 'wouter';
import { ArrowLeft, Sparkles, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useGetAlert,
  useGetAlertTimeline,
  useUpdateAlert,
  useEscalateAlert,
  useSummarizeAlert,
  getGetAlertQueryKey,
  AlertUpdateStatus,
} from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { StatusBadge } from '@/components/status-badge';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export default function AlertDetailPage() {
  const params = useParams();
  const alertId = params.id ? Number(params.id) : null;
  const queryClient = useQueryClient();

  const { data: alert, isLoading } = useGetAlert(alertId!, {
    query: { enabled: !!alertId },
  });
  const { data: timeline } = useGetAlertTimeline(alertId!, {
    query: { enabled: !!alertId },
  });

  const updateMutation = useUpdateAlert();
  const escalateMutation = useEscalateAlert();
  const summarizeMutation = useSummarizeAlert();

  const [aiSummary, setAiSummary] = useState<string | null>(null);

  const handleStatusChange = (status: AlertUpdateStatus) => {
    if (!alertId) return;
    updateMutation.mutate(
      { id: alertId, data: { status } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAlertQueryKey(alertId) });
          toast.success('Alert status updated');
        },
        onError: () => {
          toast.error('Failed to update status');
        },
      }
    );
  };

  const handleEscalate = () => {
    if (!alertId) return;
    escalateMutation.mutate(
      { id: alertId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetAlertQueryKey(alertId) });
          toast.success('Alert escalated to incident');
        },
        onError: () => {
          toast.error('Failed to escalate alert');
        },
      }
    );
  };

  const handleSummarize = () => {
    if (!alertId) return;
    summarizeMutation.mutate(
      { id: alertId },
      {
        onSuccess: (data) => {
          setAiSummary(data.summary);
          toast.success('AI summary generated');
        },
        onError: () => {
          toast.error('Failed to generate summary');
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-muted-foreground">Loading alert...</div>
      </div>
    );
  }

  if (!alert) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="text-muted-foreground">Alert not found</div>
        <Link href="/alerts">
          <Button variant="outline">Back to Alerts</Button>
        </Link>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex items-center gap-4">
        <Link href="/alerts">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">Alert #{alert.id}</h1>
          <p className="text-muted-foreground mt-1">{alert.title}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Alert Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={alert.severity} />
                <StatusBadge status={alert.status} />
                <Badge variant="outline">{alert.source}</Badge>
              </div>

              {alert.description && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Description</h3>
                  <p className="text-sm text-muted-foreground">{alert.description}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Source IP</span>
                  <p className="font-mono mt-1">{alert.srcIp || '-'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Destination IP</span>
                  <p className="font-mono mt-1">{alert.destIp || '-'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Destination Port</span>
                  <p className="font-mono mt-1">{alert.destPort || '-'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Protocol</span>
                  <p className="font-mono mt-1">{alert.protocol || '-'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Created</span>
                  <p className="mt-1">{format(new Date(alert.createdAt), 'PPpp')}</p>
                </div>
                {alert.assigneeName && (
                  <div>
                    <span className="text-muted-foreground">Assigned To</span>
                    <p className="mt-1">{alert.assigneeName}</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {alert.rawLog && (
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Raw Log</CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="bg-background p-4 rounded-md text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all">
                  {alert.rawLog}
                </pre>
              </CardContent>
            </Card>
          )}

          {aiSummary && (
            <Card className="border-card-border bg-card border-primary/30">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  AI Summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{aiSummary}</p>
              </CardContent>
            </Card>
          )}

          {timeline && timeline.length > 0 && (
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {timeline.map((event) => (
                    <div key={event.id} className="flex gap-3 text-sm">
                      <div className="text-muted-foreground font-mono text-xs whitespace-nowrap">
                        {format(new Date(event.timestamp), 'HH:mm:ss')}
                      </div>
                      <div className="flex-1">
                        <span className="font-medium">{event.action}</span>
                        {event.userName && (
                          <span className="text-muted-foreground"> by {event.userName}</span>
                        )}
                        {event.description && (
                          <p className="text-muted-foreground text-xs mt-1">{event.description}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-sm text-muted-foreground mb-2 block">Update Status</label>
                <Select
                  value={alert.status}
                  onValueChange={(v) => handleStatusChange(v as AlertUpdateStatus)}
                >
                  <SelectTrigger data-testid="select-update-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                    <SelectItem value="escalated">Escalated</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <Button
                className="w-full"
                variant="outline"
                onClick={handleSummarize}
                disabled={summarizeMutation.isPending}
                data-testid="button-ai-summarize"
              >
                <Sparkles className="w-4 h-4 mr-2" />
                {summarizeMutation.isPending ? 'Generating...' : 'AI Summarize'}
              </Button>

              <Button
                className="w-full"
                variant="destructive"
                onClick={handleEscalate}
                disabled={escalateMutation.isPending || alert.status === 'escalated'}
                data-testid="button-escalate"
              >
                <TrendingUp className="w-4 h-4 mr-2" />
                {escalateMutation.isPending ? 'Escalating...' : 'Escalate to Incident'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
