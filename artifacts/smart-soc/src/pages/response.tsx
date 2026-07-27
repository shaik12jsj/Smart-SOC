import { useState } from 'react';
import { motion } from 'framer-motion';
import { Zap, ShieldAlert, AlertTriangle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import {
  useGetResponseActions,
  useGetResponseHistory,
  useExecuteResponseAction,
  ResponseAction,
} from '@workspace/api-client-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';

export default function ResponsePage() {
  const { data: actions } = useGetResponseActions();
  const { data: history } = useGetResponseHistory({ limit: 20 });
  const executeMutation = useExecuteResponseAction();
  const queryClient = useQueryClient();

  const [selectedAction, setSelectedAction] = useState<ResponseAction | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [executionForm, setExecutionForm] = useState({
    targetType: '',
    targetValue: '',
    reason: '',
  });

  const handleExecute = () => {
    if (!selectedAction) return;

    executeMutation.mutate(
      {
        data: {
          actionId: selectedAction.id,
          targetType: executionForm.targetType,
          targetValue: executionForm.targetValue,
          reason: executionForm.reason || undefined,
        },
      },
      {
        onSuccess: (data) => {
          queryClient.invalidateQueries({ queryKey: ['/api/response/history'] });
          setIsDialogOpen(false);
          setExecutionForm({ targetType: '', targetValue: '', reason: '' });
          toast.success(data.message);
        },
        onError: () => {
          toast.error('Failed to execute response action');
        },
      }
    );
  };

  const categoryIcons = {
    network: Zap,
    process: AlertTriangle,
    user: ShieldAlert,
    service: Zap,
    notification: AlertTriangle,
    incident: ShieldAlert,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Automated Response</h1>
        <p className="text-muted-foreground mt-1">
          Execute pre-approved response actions
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Available Actions</h2>
          {actions && actions.length > 0 ? (
            <div className="space-y-3">
              {actions.map((action) => {
                const Icon = categoryIcons[action.category] || Zap;
                return (
                  <Card
                    key={action.id}
                    className="border-card-border bg-card hover:bg-muted/30 transition-colors"
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3 flex-1">
                          <div className="w-10 h-10 bg-primary/20 rounded-lg flex items-center justify-center flex-shrink-0">
                            <Icon className="w-5 h-5 text-primary" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-sm">{action.name}</h3>
                              {action.isHighRisk && (
                                <Badge variant="destructive" className="text-xs">
                                  High Risk
                                </Badge>
                              )}
                              {action.requiresApproval && (
                                <Badge variant="outline" className="text-xs">
                                  Requires Approval
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">{action.description}</p>
                            <Badge variant="secondary" className="mt-2 text-xs">
                              {action.category}
                            </Badge>
                          </div>
                        </div>
                        <Dialog open={isDialogOpen && selectedAction?.id === action.id} onOpenChange={(open) => {
                          setIsDialogOpen(open);
                          if (open) setSelectedAction(action);
                        }}>
                          <DialogTrigger asChild>
                            <Button
                              size="sm"
                              variant={action.isHighRisk ? 'destructive' : 'default'}
                              data-testid={`button-execute-${action.id}`}
                            >
                              Execute
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Execute: {action.name}</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                              <p className="text-sm text-muted-foreground">{action.description}</p>
                              {action.isHighRisk && (
                                <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3">
                                  <p className="text-sm text-destructive font-medium">
                                    Warning: This is a high-risk action. Proceed with caution.
                                  </p>
                                </div>
                              )}
                              <div>
                                <Label htmlFor="targetType">Target Type</Label>
                                <Input
                                  id="targetType"
                                  placeholder="e.g., ip, user, process"
                                  value={executionForm.targetType}
                                  onChange={(e) =>
                                    setExecutionForm({ ...executionForm, targetType: e.target.value })
                                  }
                                  data-testid="input-target-type"
                                />
                              </div>
                              <div>
                                <Label htmlFor="targetValue">Target Value</Label>
                                <Input
                                  id="targetValue"
                                  placeholder="e.g., 192.168.1.1"
                                  value={executionForm.targetValue}
                                  onChange={(e) =>
                                    setExecutionForm({ ...executionForm, targetValue: e.target.value })
                                  }
                                  data-testid="input-target-value"
                                />
                              </div>
                              <div>
                                <Label htmlFor="reason">Reason (Optional)</Label>
                                <Textarea
                                  id="reason"
                                  placeholder="Why are you executing this action?"
                                  value={executionForm.reason}
                                  onChange={(e) =>
                                    setExecutionForm({ ...executionForm, reason: e.target.value })
                                  }
                                  rows={3}
                                  data-testid="input-reason"
                                />
                              </div>
                              <Button
                                onClick={handleExecute}
                                disabled={
                                  !executionForm.targetType ||
                                  !executionForm.targetValue ||
                                  executeMutation.isPending
                                }
                                className="w-full"
                                variant={action.isHighRisk ? 'destructive' : 'default'}
                                data-testid="button-confirm-execute"
                              >
                                {executeMutation.isPending ? 'Executing...' : 'Confirm Execution'}
                              </Button>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No actions available
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Response History</h2>
          <Card className="border-card-border bg-card">
            <CardContent className="p-4">
              {history && history.length > 0 ? (
                <div className="space-y-3">
                  {history.map((entry) => (
                    <div
                      key={entry.id}
                      className="p-3 rounded-lg bg-muted/30 border border-border text-sm"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold">{entry.actionName}</span>
                        <Badge
                          variant={entry.success ? 'default' : 'destructive'}
                          className="text-xs"
                        >
                          {entry.success ? 'Success' : 'Failed'}
                        </Badge>
                      </div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        <p>
                          <span className="font-medium">Target:</span> {entry.targetValue}
                        </p>
                        {entry.executedBy && (
                          <p>
                            <span className="font-medium">By:</span> {entry.executedBy}
                          </p>
                        )}
                        {entry.reason && (
                          <p>
                            <span className="font-medium">Reason:</span> {entry.reason}
                          </p>
                        )}
                        <p>
                          <span className="font-medium">Time:</span>{' '}
                          {format(new Date(entry.executedAt), 'PPpp')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  No execution history
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
