import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Zap,
  ShieldAlert,
  AlertTriangle,
  Lock,
  Unlock,
  Terminal,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  Clock,
  UserX,
  KeyRound,
  FileSearch,
  Server,
  Layers,
  Flame,
  CheckCircle2,
  XCircle,
  Mail,
  MessageSquare,
  PlaySquare,
  Send,
  User,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/auth-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface ResponseAction {
  id: string;
  name: string;
  description: string;
  category: 'network' | 'process' | 'user' | 'service' | 'notification' | 'incident';
  requiresApproval: boolean;
  isHighRisk: boolean;
}

interface BlockedIpEntry {
  ip: string;
  reason: string;
  blockedAt: string;
  blockedBy: string;
  active: boolean;
  commands: {
    linux: string;
    windows: string;
    wazuh: string;
  };
}

interface ResponseHistoryItem {
  id: number;
  actionId: string;
  actionName: string;
  targetValue: string;
  success: boolean;
  executedBy: string | null;
  reason: string | null;
  executedAt: string;
}

export default function ResponsePage() {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedAction, setSelectedAction] = useState<ResponseAction | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [targetValue, setTargetValue] = useState('');
  const [reason, setReason] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success('Command copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Fetch Available Playbooks
  const { data: actions = [], isLoading: isLoadingActions } = useQuery<ResponseAction[]>({
    queryKey: ['response-actions'],
    queryFn: async () => {
      const res = await fetch('/api/response/actions', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch response actions');
      return res.json();
    },
    enabled: !!token,
  });

  // Fetch Active Firewall Blocklist
  const { data: blocklistData, isLoading: isLoadingBlocklist, refetch: refetchBlocklist } = useQuery<{
    activeCount: number;
    blocklist: BlockedIpEntry[];
  }>({
    queryKey: ['response-blocklist'],
    queryFn: async () => {
      const res = await fetch('/api/response/blocklist', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch blocklist');
      return res.json();
    },
    enabled: !!token,
    refetchInterval: 10000,
  });

  // Fetch Execution History
  const { data: history = [], isLoading: isLoadingHistory, refetch: refetchHistory } = useQuery<ResponseHistoryItem[]>({
    queryKey: ['response-history'],
    queryFn: async () => {
      const res = await fetch('/api/response/history?limit=30', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch history');
      return res.json();
    },
    enabled: !!token,
    refetchInterval: 15000,
  });

  // Execute Action Mutation
  const executeMutation = useMutation({
    mutationFn: async ({ actionId, target, note }: { actionId: string; target: string; note: string }) => {
      const res = await fetch('/api/response/actions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          actionId,
          targetType: 'endpoint',
          targetValue: target,
          reason: note,
        }),
      });
      if (!res.ok) throw new Error('Failed to execute response');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message);
      setIsDialogOpen(false);
      setTargetValue('');
      setReason('');
      queryClient.invalidateQueries({ queryKey: ['response-history'] });
      queryClient.invalidateQueries({ queryKey: ['response-blocklist'] });
      queryClient.invalidateQueries({ queryKey: ['assets'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Action execution failed');
    },
  });

  // Unblock IP Mutation
  const unblockMutation = useMutation({
    mutationFn: async (ip: string) => {
      const res = await fetch('/api/response/blocklist/unblock', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip }),
      });
      if (!res.ok) throw new Error('Failed to unblock IP');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message);
      queryClient.invalidateQueries({ queryKey: ['response-blocklist'] });
      queryClient.invalidateQueries({ queryKey: ['response-history'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to unblock IP');
    },
  });

  const categoryIcons: Record<string, any> = {
    network: Zap,
    process: Terminal,
    user: UserX,
    service: Server,
    notification: Mail,
    incident: ShieldAlert,
  };

  const activeBlocked = (blocklistData?.blocklist || []).filter((b) => b.active);
  const filteredActions = activeCategory === 'all'
    ? actions
    : actions.filter((a) => a.category === activeCategory);

  const categories = ['all', 'network', 'process', 'user', 'service', 'notification', 'incident'];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Automated Response</h1>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
              Security Orchestration
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Execute pre-approved response actions and automated threat containment playbooks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              refetchBlocklist();
              refetchHistory();
            }}
            className="gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh SOAR Telemetry
          </Button>
        </div>
      </div>

      {/* Top SOAR Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Firewall Blocks</p>
              <h3 className="text-2xl font-bold mt-1 text-red-500">{activeBlocked.length}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Dropped at perimeter</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-red-500/10 flex items-center justify-center text-red-500">
              <Lock className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Available Actions</p>
              <h3 className="text-2xl font-bold mt-1 text-primary">{actions.length}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Pre-configured mitigations</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Zap className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Response History</p>
              <h3 className="text-2xl font-bold mt-1 text-emerald-500">{history.length}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Logged in audit trail</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Requires Approval</p>
              <h3 className="text-2xl font-bold mt-1 text-amber-500">
                {actions.filter((a) => a.requiresApproval).length}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">High-risk gated actions</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
              <ShieldAlert className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ACTIVE PERIMETER CONTAINMENT BANNER (IF BLOCKED HOSTS EXIST) */}
      {activeBlocked.length > 0 && (
        <Card className="border-red-500/30 bg-red-950/10 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2 text-red-400">
                  <Lock className="w-4 h-4 text-red-500" />
                  Active Perimeter Firewall Drops ({activeBlocked.length} Threat Isolated)
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground">
                  Adversary nodes actively dropped at kernel packet filter and perimeter firewalls.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeBlocked.map((item, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-lg border border-red-500/30 bg-background/60 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded bg-red-500/20 text-red-400 font-mono text-sm font-bold">
                      {item.ip}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">
                          Blocked by {item.blockedBy}
                        </span>
                        <Badge variant="outline" className="text-[10px] bg-red-500/10 text-red-400 border-red-500/30">
                          ACTIVE DROP
                        </Badge>
                      </div>
                      <span className="text-[11px] text-muted-foreground block">
                        {format(new Date(item.blockedAt), 'MMM dd, yyyy, h:mm:ss a')}
                      </span>
                    </div>
                  </div>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => unblockMutation.mutate(item.ip)}
                    disabled={unblockMutation.isPending}
                    className="text-xs border-border hover:border-emerald-500/50 hover:text-emerald-400 gap-1.5 h-8"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Unblock & Restore
                  </Button>
                </div>

                <p className="text-xs text-foreground/80 bg-muted/40 p-2 rounded border border-border/40">
                  <span className="font-semibold text-muted-foreground mr-1">Reason:</span>
                  {item.reason}
                </p>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                  <span className="flex items-center gap-1 font-mono text-[10px]">
                    <Terminal className="w-3 h-3 text-primary" /> {item.commands?.linux || `sudo iptables -I INPUT -s ${item.ip} -j DROP`}
                  </span>
                  <button
                    onClick={() => copyToClipboard(item.commands?.linux || `sudo iptables -I INPUT -s ${item.ip} -j DROP`, `banner-cmd-${idx}`)}
                    className="hover:text-foreground flex items-center gap-1 text-[10px]"
                  >
                    {copiedId === `banner-cmd-${idx}` ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    Copy CLI
                  </button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* SECTION 1: AVAILABLE ACTIONS (SINGLE-PANE VIEW) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary" />
              Available Actions
            </h2>
            <p className="text-xs text-muted-foreground">
              Select any pre-configured response action to execute containment or triage
            </p>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <Button
                key={cat}
                variant={activeCategory === cat ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveCategory(cat)}
                className="text-xs capitalize h-7 px-2.5"
              >
                {cat === 'all' ? 'All' : cat}
              </Button>
            ))}
          </div>
        </div>

        {/* 12 Response Actions Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredActions.map((action) => {
            const Icon = categoryIcons[action.category] || Zap;

            return (
              <Card
                key={action.id}
                className="border-card-border bg-card hover:border-primary/40 transition-colors flex flex-col justify-between"
              >
                <CardContent className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-primary/10 text-primary">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-xs text-foreground">
                            {action.name}
                          </h3>
                          <Badge variant="outline" className="text-[9px] capitalize mt-0.5 py-0 px-1.5">
                            {action.category}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        {action.isHighRisk && (
                          <Badge variant="destructive" className="text-[9px] py-0 px-1.5">
                            High Risk
                          </Badge>
                        )}
                        {action.requiresApproval && (
                          <Badge variant="outline" className="text-[9px] text-amber-500 border-amber-500/30 py-0 px-1.5">
                            Requires Approval
                          </Badge>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {action.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-border/40 flex items-center justify-between">
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {action.category}
                    </span>
                    <Button
                      size="sm"
                      variant={action.isHighRisk ? 'destructive' : 'default'}
                      onClick={() => {
                        setSelectedAction(action);
                        setTargetValue(
                          action.id === 'block_ip' || action.id === 'unblock_ip'
                            ? '192.168.56.106'
                            : action.id === 'isolate_host'
                            ? '192.168.56.3'
                            : action.id === 'kill_process'
                            ? 'nmap'
                            : action.id === 'disable_user'
                            ? 'svc_backup2'
                            : action.id === 'send_email'
                            ? 'soc-team@corp.local'
                            : ''
                        );
                        setReason('');
                        setIsDialogOpen(true);
                      }}
                      className="text-xs h-7 px-3"
                    >
                      Execute
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: RESPONSE HISTORY (SINGLE-PANE VIEW) */}
      <Card className="border-card-border bg-card shadow-sm">
        <CardHeader className="pb-3 border-b border-border/50">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-500" />
                Response History
              </CardTitle>
              <CardDescription className="text-xs">
                Audit trail of manual and automated security response actions
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs">
              {history.length} Events Logged
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {history.length > 0 ? (
            <div className="divide-y divide-border/40">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-4 hover:bg-muted/20 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-foreground flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-primary" />
                        {item.actionName}
                      </span>
                      {item.success ? (
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[10px] py-0 px-1.5">
                          Success
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                          Failed
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        <span className="font-semibold text-foreground">Target: </span>
                        <code className="text-primary font-mono text-[11px] px-1 py-0.5 rounded bg-muted/60">
                          {item.targetValue}
                        </code>
                      </span>
                      {item.executedBy && (
                        <span>
                          <span className="font-semibold text-foreground">By: </span>
                          {item.executedBy}
                        </span>
                      )}
                      <span>
                        <span className="font-semibold text-foreground">Time: </span>
                        {format(new Date(item.executedAt), 'MMM dd, yyyy, h:mm:ss a')}
                      </span>
                    </div>

                    {item.reason && (
                      <p className="text-xs text-foreground/80 mt-1">
                        <span className="font-semibold text-muted-foreground mr-1">Reason:</span>
                        {item.reason}
                      </p>
                    )}
                  </div>

                  {/* Quick Action Button for Blocked IPs */}
                  {item.actionId === 'block_ip' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => unblockMutation.mutate(item.targetValue)}
                      disabled={unblockMutation.isPending}
                      className="text-xs h-7 text-muted-foreground hover:text-foreground self-start md:self-center"
                    >
                      <Unlock className="w-3 h-3 mr-1" />
                      Unblock
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground text-xs">
              No automated responses executed yet.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Execution Confirmation Modal */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary" />
              Execute: {selectedAction?.name}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {selectedAction?.description}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {selectedAction?.isHighRisk && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">High Risk Containment Action</span>
                  <span>Executing this action may impact network routing or isolate the endpoint. Verify target before proceeding.</span>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="target-input">
                Target Value (IP Address, Hostname, Account, or Process Name)
              </Label>
              <Input
                id="target-input"
                placeholder="e.g. 192.168.56.106, ubuntu-victim-srv01, or svc_backup2"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason-input">Incident / Justification Reason</Label>
              <Textarea
                id="reason-input"
                placeholder="Justify why this containment action is required (e.g. Suspicious brute force attempts detected by SOC)..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
              />
            </div>

            {/* Live Command Preview */}
            <div className="space-y-1.5">
              <Label className="text-muted-foreground flex items-center gap-1">
                <Terminal className="w-3.5 h-3.5 text-primary" />
                SOAR CLI Command Preview
              </Label>
              <pre className="p-2.5 rounded bg-black/70 font-mono text-emerald-400 text-xs overflow-x-auto border border-border">
                {selectedAction?.id === 'block_ip'
                  ? `sudo iptables -I INPUT -s ${targetValue || '<TARGET_IP>'} -j DROP`
                  : selectedAction?.id === 'unblock_ip'
                  ? `sudo iptables -D INPUT -s ${targetValue || '<TARGET_IP>'} -j DROP`
                  : selectedAction?.id === 'isolate_host'
                  ? `sudo iptables -P INPUT DROP && sudo iptables -A INPUT -p tcp --dport 22 -j ACCEPT`
                  : selectedAction?.id === 'kill_process'
                  ? `sudo kill -9 $(pgrep -f ${targetValue || '<PROCESS>'})`
                  : selectedAction?.id === 'disable_user'
                  ? `sudo usermod -L ${targetValue || '<USERNAME>'} && sudo pkill -u ${targetValue || '<USERNAME>'}`
                  : selectedAction?.id === 'reset_password'
                  ? `sudo chage -d 0 ${targetValue || '<USERNAME>'}`
                  : selectedAction?.id === 'restart_service'
                  ? `sudo systemctl restart ${targetValue || '<SERVICE>'}`
                  : selectedAction?.id === 'send_slack'
                  ? `curl -X POST -H 'Content-type: application/json' --data '{"text":"SmartSOC Alert: ${targetValue || '<ALERT>'}"}' $SLACK_WEBHOOK_URL`
                  : selectedAction?.id === 'send_email'
                  ? `mail -s "SmartSOC Alert" ${targetValue || '<EMAIL>'} < /tmp/alert.txt`
                  : selectedAction?.id === 'execute_playbook'
                  ? `ansible-playbook /opt/smartsoc/playbooks/${targetValue || '<PLAYBOOK>'}.yml`
                  : selectedAction?.id === 'collect_forensics'
                  ? `sudo tar -czf /tmp/forensics-${Date.now()}.tar.gz /var/log/ /etc/passwd`
                  : `echo "Executing ${selectedAction?.name} on ${targetValue || '<TARGET>'}"`}
              </pre>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (selectedAction) {
                  executeMutation.mutate({
                    actionId: selectedAction.id,
                    target: targetValue,
                    note: reason,
                  });
                }
              }}
              disabled={!targetValue || executeMutation.isPending}
              variant={selectedAction?.isHighRisk ? 'destructive' : 'default'}
            >
              {executeMutation.isPending ? 'Executing...' : 'Confirm & Execute'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
