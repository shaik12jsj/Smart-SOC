import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, Link } from 'wouter';
import { ArrowLeft, Sparkles, TrendingUp } from 'lucide-react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
  getGetAlertTimelineQueryKey,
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
    query: {
      queryKey: getGetAlertQueryKey(alertId!),
      enabled: !!alertId,
    },
  });

  const { data: timeline } = useGetAlertTimeline(alertId!, {
    query: {
      queryKey: getGetAlertTimelineQueryKey(alertId!),
      enabled: !!alertId,
    },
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
          queryClient.invalidateQueries({
            queryKey: getGetAlertQueryKey(alertId),
          });

          toast.success('Alert status updated');
        },
        onError: () => {
          toast.error('Failed to update status');
        },
      },
    );
  };

  const handleEscalate = () => {
    if (!alertId) return;

    escalateMutation.mutate(
      { id: alertId },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getGetAlertQueryKey(alertId),
          });

          toast.success('Alert escalated');
        },
        onError: () => {
          toast.error('Failed to escalate alert');
        },
      },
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
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-muted-foreground">Loading alert...</div>
      </div>
    );
  }

  if (!alert) {
    return (
      <div className="space-y-4">
        <Link href="/alerts">
          <Button variant="ghost">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Alerts
          </Button>
        </Link>

        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">Alert not found.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center gap-4">
        <Link href="/alerts">
          <Button
            variant="ghost"
            size="icon"
            data-testid="button-back"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>

        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">
            Alert #{alert.id}
          </h1>

          <p className="mt-1 text-muted-foreground">
            {alert.title}
          </p>
        </div>
      </div>

      {/* Main Content */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left Column */}
          <div className="space-y-6 lg:col-span-2">
            {/* Alert Details */}
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Alert Details
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Severity / Status / Source */}
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={alert.severity} />
                  <StatusBadge status={alert.status} />
                  <Badge variant="outline">
                    {alert.source}
                  </Badge>
                </div>

                {/* Description */}
                {alert.description && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">
                      Description
                    </h3>

                    <p className="text-sm text-muted-foreground">
                      {alert.description}
                    </p>
                  </div>
                )}

                {/* Alert Metadata */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">
                      Source IP
                    </span>
                    <p className="mt-1 font-mono">
                      {alert.srcIp || '-'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Destination IP
                    </span>
                    <p className="mt-1 font-mono">
                      {alert.destIp || '-'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Destination Port
                    </span>
                    <p className="mt-1 font-mono">
                      {alert.destPort || '-'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Protocol
                    </span>
                    <p className="mt-1 font-mono">
                      {alert.protocol || '-'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Created
                    </span>
                    <p className="mt-1">
                      {alert.createdAt
                        ? format(new Date(alert.createdAt), 'PPpp')
                        : '-'}
                    </p>
                  </div>

                  {alert.assigneeName && (
                    <div>
                      <span className="text-muted-foreground">
                        Assigned To
                      </span>
                      <p className="mt-1">
                        {alert.assigneeName}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Raw Log */}
            {alert.rawLog && (
              <Card className="border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">
                    Raw Log
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-background p-4 font-mono text-xs">
                    {alert.rawLog}
                  </pre>
                </CardContent>
              </Card>
            )}

            {/* AI Summary */}
            {aiSummary && (
              <Card className="border-primary/30 border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Sparkles className="h-4 w-4 text-primary" />
                    AI Summary
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {aiSummary}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Timeline */}
            {timeline && timeline.length > 0 && (
              <Card className="border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="text-base font-semibold">
                    Timeline
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <div className="space-y-3">
                    {timeline.map((event) => (
                      <div
                        key={event.id}
                        className="flex gap-3 text-sm"
                      >
                        <div className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                          {format(
                            new Date(event.timestamp),
                            'HH:mm:ss',
                          )}
                        </div>

                        <div className="flex-1">
                          <span className="font-medium">
                            {event.action}
                          </span>

                          {event.userName && (
                            <span className="text-muted-foreground">
                              {' '}
                              by {event.userName}
                            </span>
                          )}

                          {event.description && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {event.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column - Actions */}
          <div className="space-y-6">
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Actions
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                {/* Update Status */}
                <div>
                  <label className="mb-2 block text-sm text-muted-foreground">
                    Update Status
                  </label>

                  <Select
                    value={alert.status}
                    onValueChange={(value) =>
                      handleStatusChange(
                        value as AlertUpdateStatus,
                      )
                    }
                    disabled={updateMutation.isPending}
                  >
                    <SelectTrigger data-testid="select-update-status">
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="open">
                        Open
                      </SelectItem>

                      <SelectItem value="in_progress">
                        In Progress
                      </SelectItem>

                      <SelectItem value="closed">
                        Closed
                      </SelectItem>

                      <SelectItem value="escalated">
                        Escalated
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* AI Summarize */}
                <Button
                  className="w-full"
                  variant="outline"
                  onClick={handleSummarize}
                  disabled={summarizeMutation.isPending}
                  data-testid="button-ai-summarize"
                >
                  <Sparkles className="mr-2 h-4 w-4" />

                  {summarizeMutation.isPending
                    ? 'Generating...'
                    : 'AI Summarize'}
                </Button>

                {/* Escalate */}
                <Button
                  className="w-full"
                  variant="destructive"
                  onClick={handleEscalate}
                  disabled={
                    escalateMutation.isPending ||
                    alert.status === 'escalated'
                  }
                  data-testid="button-escalate"
                >
                  <TrendingUp className="mr-2 h-4 w-4" />

                  {escalateMutation.isPending
                    ? 'Escalating...'
                    : 'Escalate to Incident'}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </motion.div>
    </div>
  );
}