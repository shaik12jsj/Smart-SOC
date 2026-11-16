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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
    notification: AlertTriangle,
    incident: ShieldAlert,
  };

  const activeBlocked = (blocklistData?.blocklist || []).filter((b) => b.active);
  const filteredActions = activeCategory === 'all'
    ? actions
    : actions.filter((a) => a.category === activeCategory);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Automated Response & SOAR</h1>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs">
              Security Orchestration
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Execute automated network containment, endpoint isolation, credential revocation, and firewall enforcement playbooks.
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
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Ready SOAR Playbooks</p>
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
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Executions</p>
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
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">High-Risk Approval Gates</p>
              <h3 className="text-2xl font-bold mt-1 text-amber-500">
                {actions.filter((a) => a.requiresApproval).length}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">Dual-authorization required</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
              <ShieldAlert className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs: Active Blocklist vs Playbook Library vs Audit Log */}
      <Tabs defaultValue="blocklist" className="space-y-4">
        <TabsList className="bg-card border border-border">
          <TabsTrigger value="blocklist" className="gap-1.5 text-xs">
            <Lock className="w-3.5 h-3.5 text-red-500" />
            Active Firewall Blocklist ({activeBlocked.length})
          </TabsTrigger>
          <TabsTrigger value="playbooks" className="gap-1.5 text-xs">
            <Zap className="w-3.5 h-3.5 text-primary" />
            Response Playbook Library ({actions.length})
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-1.5 text-xs">
            <Clock className="w-3.5 h-3.5 text-emerald-500" />
            SOAR Execution Audit Log ({history.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: ACTIVE FIREWALL BLOCKLIST */}
        <TabsContent value="blocklist" className="space-y-4">
          <Card className="border-card-border bg-card">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Lock className="w-5 h-5 text-red-500" />
                    Perimeter Firewall Drops & Active Deny Rules
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Adversary IP addresses currently blocked at network perimeter, iptables, and Windows Defender Firewall.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="text-xs gap-1.5 border-red-500/30 text-red-400 hover:bg-red-500/10"
                  onClick={() => {
                    const blockAction = actions.find((a) => a.id === 'block_ip');
                    if (blockAction) {
                      setSelectedAction(blockAction);
                      setTargetValue('192.168.56.106');
                      setReason('Manual containment of adversary port scan');
                      setIsDialogOpen(true);
                    }
                  }}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Add Manual Firewall Block
                </Button>
              </div>
            </CardHeader>

            <CardContent>
              {activeBlocked.length > 0 ? (
                <div className="space-y-3">
                  {activeBlocked.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-red-500/30 bg-red-950/10 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-red-500/20 text-red-400 font-mono text-sm font-bold">
                            {item.ip}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                Blocked by {item.blockedBy}
                              </span>
                              <Badge variant="outline" className="text-[10px] bg-red-500/10 text-red-400 border-red-500/30">
                                ACTIVE DROP
                              </Badge>
                            </div>
                            <span className="text-xs text-muted-foreground block mt-0.5">
                              {format(new Date(item.blockedAt), 'MMM dd, yyyy HH:mm:ss')}
                            </span>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => unblockMutation.mutate(item.ip)}
                          disabled={unblockMutation.isPending}
                          className="text-xs border-border hover:border-emerald-500/50 hover:text-emerald-400 gap-1.5"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          Unblock & Restore
                        </Button>
                      </div>

                      <p className="text-xs text-foreground/80 bg-background/50 p-2.5 rounded-lg border border-border/50">
                        <span className="font-semibold text-muted-foreground mr-1">Reason:</span>
                        {item.reason}
                      </p>

                      {/* Generated Firewall CLI Command */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1 font-mono">
                            <Terminal className="w-3 h-3 text-primary" /> Active Rule Command (iptables):
                          </span>
                          <button
                            onClick={() => copyToClipboard(item.commands?.linux || `sudo iptables -I INPUT -s ${item.ip} -j DROP`, `cmd-${idx}`)}
                            className="hover:text-foreground flex items-center gap-1 text-[10px]"
                          >
                            {copiedId === `cmd-${idx}` ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            Copy CLI
                          </button>
                        </div>
                        <pre className="p-2.5 rounded bg-black/60 font-mono text-xs text-emerald-400 overflow-x-auto border border-border/40">
                          {item.commands?.linux || `sudo iptables -I INPUT -s ${item.ip} -j DROP`}
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground space-y-2">
                  <ShieldCheck className="w-10 h-10 mx-auto text-emerald-500/50" />
                  <p className="text-sm font-medium">No active firewall blocks</p>
                  <p className="text-xs text-muted-foreground">
                    Perimeter routing is unblocked. When threats are detected, use the Playbooks tab to isolate attacker IPs.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: RESPONSE PLAYBOOK LIBRARY */}
        <TabsContent value="playbooks" className="space-y-4">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {['all', 'network', 'process', 'user', 'service', 'incident'].map((cat) => (
              <Button
                key={cat}
                variant={activeCategory === cat ? 'default' : 'outline'}
                size="sm"
                onClick={() => setActiveCategory(cat)}
                className="text-xs capitalize h-8"
              >
                {cat === 'all' ? 'All Categories' : cat}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredActions.map((action) => {
              const Icon = categoryIcons[action.category] || Zap;

              return (
                <Card
                  key={action.id}
                  className="border-card-border bg-card hover:border-primary/40 transition-colors flex flex-col justify-between"
                >
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-primary/10 text-primary">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                            {action.name}
                          </h3>
                          <Badge variant="outline" className="text-[10px] capitalize mt-0.5">
                            {action.category}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1">
                        {action.isHighRisk && (
                          <Badge variant="destructive" className="text-[10px]">
                            High Risk
                          </Badge>
                        )}
                        {action.requiresApproval && (
                          <Badge variant="outline" className="text-[10px] text-amber-500 border-amber-500/30">
                            Manager Gate
                          </Badge>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {action.description}
                    </p>

                    <div className="pt-2 border-t border-border/50 flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground font-mono">
                        Playbook ID: {action.id}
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
                              : ''
                          );
                          setReason('');
                          setIsDialogOpen(true);
                        }}
                        className="text-xs h-8"
                      >
                        Launch Playbook
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* TAB 3: SOAR EXECUTION AUDIT LOG */}
        <TabsContent value="history" className="space-y-4">
          <Card className="border-card-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-500" />
                SOAR Incident Response Audit Trail
              </CardTitle>
              <CardDescription className="text-xs">
                Tamper-evident log of all manual and automated remediation actions executed in SmartSOC.
              </CardDescription>
            </CardHeader>

            <CardContent>
              {history.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="pb-2.5 font-semibold text-muted-foreground">Action</th>
                        <th className="pb-2.5 font-semibold text-muted-foreground">Target Endpoint / Entity</th>
                        <th className="pb-2.5 font-semibold text-muted-foreground">Execution Status</th>
                        <th className="pb-2.5 font-semibold text-muted-foreground">Analyst / Trigger</th>
                        <th className="pb-2.5 font-semibold text-muted-foreground">Reason / Notes</th>
                        <th className="pb-2.5 font-semibold text-muted-foreground">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((item) => (
                        <tr key={item.id} className="border-b border-border/40 hover:bg-muted/30">
                          <td className="py-2.5 font-medium flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-primary" />
                            {item.actionName}
                          </td>
                          <td className="py-2.5 font-mono text-[11px] text-foreground">
                            {item.targetValue}
                          </td>
                          <td className="py-2.5">
                            {item.success ? (
                              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[10px]">
                                SUCCESS
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-[10px]">
                                FAILED
                              </Badge>
                            )}
                          </td>
                          <td className="py-2.5 text-muted-foreground">
                            {item.executedBy || 'System Automation'}
                          </td>
                          <td className="py-2.5 text-muted-foreground max-w-xs truncate">
                            {item.reason || '-'}
                          </td>
                          <td className="py-2.5 text-muted-foreground">
                            {format(new Date(item.executedAt), 'MMM dd, HH:mm:ss')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12 text-muted-foreground">
                  No automated responses executed yet.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Execution Dialog */}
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
                Target Value (IP Address, Hostname, or Process Name)
              </Label>
              <Input
                id="target-input"
                placeholder="e.g. 192.168.56.106 or ubuntu-victim-srv01"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason-input">Incident / Triage Reason</Label>
              <Textarea
                id="reason-input"
                placeholder="Justify why this containment action is required (e.g. repeated Nmap recon from Kali)..."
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
