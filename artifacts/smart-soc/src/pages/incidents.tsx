import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { Search, Plus, GitBranch, ShieldCheck, ShieldX, ArrowRight, Layers, Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useGetIncidents,
  useCreateIncident,
  useGetAlerts,
  getGetAlertsQueryKey,
  GetIncidentsStatus,
  GetIncidentsPriority,
  IncidentInputPriority,
} from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { StatusBadge } from '@/components/status-badge';
import { RiskScoreBar } from '@/components/risk-score-bar';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';

interface AttackSequenceSummary {
  id: number;
  sequenceNumber: string;
  title: string;
  description: string | null;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: string;
  primarySrcIp: string | null;
  primaryDestIp: string | null;
  riskScore: number;
  confidence: number;
  mitreTactics: string[];
  mitreTechniques: string[];
  firstSeenAt: string;
  lastSeenAt: string;
}

interface LinkedSequenceAlert {
  relationshipType: string;
  linkedAt: string;
  alert: {
    id: number;
    title: string;
    description: string | null;
    severity: 'critical' | 'high' | 'medium' | 'low';
    status: 'open' | 'in_progress' | 'closed' | 'escalated';
    source: string;
    srcIp: string | null;
    destIp: string | null;
    destPort: number | null;
    protocol: string | null;
    createdAt: string;
    updatedAt: string;
  };
}

interface AttackSequenceDetail extends AttackSequenceSummary {
  alerts: LinkedSequenceAlert[];
}

async function fetchJsonWithAuth<T>(url: string): Promise<T> {
  const token = localStorage.getItem('soc_token');
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

export default function IncidentsPage() {
  const [activeTab, setActiveTab] = useState<'incidents' | 'sequences'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'sequences' ? 'sequences' : 'incidents';
  });
  const [selectedSequenceId, setSelectedSequenceId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<GetIncidentsStatus | 'all'>('all');
  const [priority, setPriority] = useState<GetIncidentsPriority | 'all'>('all');
  const [page, setPage] = useState(1);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [newIncident, setNewIncident] = useState({
    title: '',
    description: '',
    priority: 'high' as IncidentInputPriority,
  });

  const queryClient = useQueryClient();

  const { data, isLoading } = useGetIncidents({
    search: search || undefined,
    status: status !== 'all' ? status : undefined,
    priority: priority !== 'all' ? priority : undefined,
    page,
    limit: 20,
  });

  const { data: sequences = [], isLoading: isSequencesLoading } = useQuery<AttackSequenceSummary[]>({
    queryKey: ['/api/attack-sequences'],
    queryFn: () => fetchJsonWithAuth<AttackSequenceSummary[]>('/api/attack-sequences'),
    refetchInterval: 10000,
  });

  useEffect(() => {
    if (sequences.length > 0 && selectedSequenceId === null) {
      setSelectedSequenceId(sequences[0].id);
    }
  }, [sequences, selectedSequenceId]);

  const activeSequenceId = selectedSequenceId ?? sequences[0]?.id ?? null;

  const { data: sequenceDetail, isLoading: isSequenceDetailLoading } = useQuery<AttackSequenceDetail>({
    queryKey: ['/api/attack-sequences', activeSequenceId],
    queryFn: () => fetchJsonWithAuth<AttackSequenceDetail>(`/api/attack-sequences/${activeSequenceId}`),
    enabled: activeTab === 'sequences' && activeSequenceId !== null,
    refetchInterval: 10000,
  });

  const recentAlertParams = { page: 1, limit: 25 };
  const { data: recentAlertsData } = useGetAlerts(recentAlertParams, {
    query: {
      queryKey: getGetAlertsQueryKey(recentAlertParams),
      enabled: activeTab === 'sequences',
      refetchInterval: 10000,
    },
  });

  const linkedAlertIds = new Set((sequenceDetail?.alerts || []).map((entry) => entry.alert.id));
  const uncorrelatedAlerts = (recentAlertsData?.data || []).filter((a) => {
    if (linkedAlertIds.has(a.id)) return false;
    if (!sequenceDetail) return true;
    return a.srcIp !== sequenceDetail.primarySrcIp || a.destIp !== sequenceDetail.primaryDestIp;
  });

  const createMutation = useCreateIncident();

  const handleCreate = () => {
    createMutation.mutate(
      { data: newIncident },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/incidents'] });
          setIsDialogOpen(false);
          setNewIncident({ title: '', description: '', priority: 'high' });
          toast.success('Incident created');
        },
        onError: () => {
          toast.error('Failed to create incident');
        },
      }
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Incidents &amp; Attack Sequences</h1>
          <p className="text-muted-foreground mt-1">
            {data?.total || 0} total incidents · {sequences.length} correlated attack sequence{sequences.length === 1 ? '' : 's'}
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-incident">
              <Plus className="w-4 h-4 mr-2" />
              Create Incident
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Incident</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  value={newIncident.title}
                  onChange={(e) => setNewIncident({ ...newIncident, title: e.target.value })}
                  data-testid="input-incident-title"
                />
              </div>
              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={newIncident.description}
                  onChange={(e) => setNewIncident({ ...newIncident, description: e.target.value })}
                  rows={4}
                  data-testid="input-incident-description"
                />
              </div>
              <div>
                <Label htmlFor="priority">Priority</Label>
                <Select
                  value={newIncident.priority}
                  onValueChange={(v) => setNewIncident({ ...newIncident, priority: v as IncidentInputPriority })}
                >
                  <SelectTrigger id="priority" data-testid="select-incident-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="critical">Critical</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleCreate}
                disabled={!newIncident.title || createMutation.isPending}
                className="w-full"
                data-testid="button-save-incident"
              >
                {createMutation.isPending ? 'Creating...' : 'Create Incident'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex items-center gap-2 border-b border-card-border pb-3">
        <Button
          variant={activeTab === 'incidents' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveTab('incidents')}
          data-testid="tab-incidents"
        >
          Incidents ({data?.total || 0})
        </Button>
        <Button
          variant={activeTab === 'sequences' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveTab('sequences')}
          data-testid="tab-attack-sequences"
        >
          <GitBranch className="w-4 h-4 mr-2" />
          Attack Sequences ({sequences.length})
        </Button>
      </div>

      {activeTab === 'sequences' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-card-border bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Correlated Sequences</p>
                    <p className="text-2xl font-bold mt-1">{sequences.length}</p>
                  </div>
                  <GitBranch className="w-5 h-5 text-cyan-400" />
                </div>
                <p className="text-xs text-muted-foreground mt-2">Cross-source Suricata + Wazuh chains (10m window)</p>
              </CardContent>
            </Card>
            <Card className="border-card-border bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Active Confidence</p>
                    <p className="text-2xl font-bold mt-1 text-emerald-400">
                      {sequenceDetail ? `${Math.round(sequenceDetail.confidence * 100)}%` : '--'}
                    </p>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <p className="text-xs text-muted-foreground mt-2">Threshold ≥ 70% required to link multi-sensor alerts</p>
              </CardContent>
            </Card>
            <Card className="border-card-border bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider">Uncorrelated Alerts</p>
                    <p className="text-2xl font-bold mt-1">{uncorrelatedAlerts.length}</p>
                  </div>
                  <ShieldX className="w-5 h-5 text-slate-400" />
                </div>
                <p className="text-xs text-muted-foreground mt-2">Isolated / unrelated IPs produce no false sequence</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="border-card-border bg-card lg:col-span-2">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    Cross-Source Attack Sequence View
                  </CardTitle>
                  {sequenceDetail && (
                    <span className="font-mono text-xs px-2.5 py-1 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                      {sequenceDetail.sequenceNumber}
                    </span>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {isSequencesLoading || isSequenceDetailLoading ? (
                  <div className="text-center py-12 text-muted-foreground">Loading attack sequences...</div>
                ) : sequenceDetail ? (
                  <div className="space-y-5">
                    <div className="p-4 rounded-lg border border-card-border bg-muted/20 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <SeverityBadge severity={sequenceDetail.severity} />
                          <Badge variant="outline" className="uppercase text-xs bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                            {sequenceDetail.status}
                          </Badge>
                          <Badge variant="outline" className="text-xs bg-cyan-500/10 text-cyan-300 border-cyan-500/30">
                            Confidence: {Math.round(sequenceDetail.confidence * 100)}%
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(sequenceDetail.lastSeenAt), 'MMM dd, yyyy h:mm:ss a')}
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold">{sequenceDetail.title}</h3>
                      {sequenceDetail.description && (
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {sequenceDetail.description}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div className="text-xs font-mono bg-background/50 p-2.5 rounded border border-card-border flex items-center gap-2">
                          <span className="text-muted-foreground">Flow:</span>
                          <span className="text-red-300">{sequenceDetail.primarySrcIp || 'unknown'}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-cyan-300">{sequenceDetail.primaryDestIp || 'unknown'}</span>
                        </div>
                        <div className="bg-background/50 p-2.5 rounded border border-card-border flex items-center justify-between gap-3">
                          <span className="text-xs text-muted-foreground whitespace-nowrap">Sequence Risk</span>
                          <div className="flex-1">
                            <RiskScoreBar score={sequenceDetail.riskScore} />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {sequenceDetail.mitreTactics.map((tactic) => (
                          <Badge key={tactic} variant="outline" className="text-xs bg-purple-500/15 text-purple-300 border-purple-500/30">
                            Tactic: {tactic}
                          </Badge>
                        ))}
                        {sequenceDetail.mitreTechniques.map((tech) => (
                          <Badge key={tech} variant="outline" className="text-xs font-mono bg-amber-500/15 text-amber-300 border-amber-500/30">
                            {tech}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                        Correlated Sensor Alerts ({sequenceDetail.alerts.length})
                      </h4>
                      <div className="space-y-2.5">
                        {sequenceDetail.alerts.map((item) => (
                          <Link
                            key={item.alert.id}
                            href={`/alerts/${item.alert.id}`}
                            className="block p-3.5 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                  <span className="font-mono text-xs text-cyan-300">Alert #{item.alert.id}</span>
                                  <SeverityBadge severity={item.alert.severity} />
                                  <StatusBadge status={item.alert.status} />
                                  <span className="text-xs uppercase font-mono bg-secondary px-2 py-0.5 rounded">
                                    {item.alert.source}
                                  </span>
                                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                                    {item.relationshipType}
                                  </span>
                                </div>
                                <p className="text-sm font-medium truncate">{item.alert.title}</p>
                                <div className="flex items-center gap-4 mt-1.5 text-xs font-mono text-muted-foreground">
                                  <span>Src: {item.alert.srcIp || 'unknown'}</span>
                                  <span>Dst: {item.alert.destIp || 'unknown'}</span>
                                  {item.alert.protocol && <span>Proto: {item.alert.protocol}</span>}
                                </div>
                              </div>
                              <span className="text-xs text-muted-foreground whitespace-nowrap">
                                {format(new Date(item.alert.updatedAt || item.alert.createdAt), 'MMM dd, h:mm:ss a')}
                              </span>
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-muted-foreground">
                    No correlated attack sequences recorded yet. Run a Suricata scan and Wazuh SSH attempt from the same source IP within 10 minutes.
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card className="border-card-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Activity className="w-4 h-4 text-cyan-400" />
                    Detected Sequences ({sequences.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {sequences.length > 0 ? (
                    sequences.map((seq) => (
                      <button
                        key={seq.id}
                        type="button"
                        onClick={() => setSelectedSequenceId(seq.id)}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          activeSequenceId === seq.id
                            ? 'border-cyan-500/50 bg-cyan-500/10'
                            : 'border-card-border hover:bg-muted/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono text-xs text-cyan-300">{seq.sequenceNumber}</span>
                          <SeverityBadge severity={seq.severity} />
                        </div>
                        <p className="text-xs font-semibold truncate">{seq.title}</p>
                        <p className="text-[11px] font-mono text-muted-foreground mt-1">
                          {seq.primarySrcIp} → {seq.primaryDestIp} ({Math.round(seq.confidence * 100)}%)
                        </p>
                      </button>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No sequences yet.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="border-card-border bg-card">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ShieldX className="w-4 h-4 text-slate-400" />
                    Negative-Test Verification (Uncorrelated Alerts)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <p className="text-xs text-muted-foreground mb-2">
                    Alerts from unrelated source/target pairs or outside the 10-minute window remain isolated and do not form an attack sequence.
                  </p>
                  {uncorrelatedAlerts.slice(0, 4).map((alert) => (
                    <Link
                      key={alert.id}
                      href={`/alerts/${alert.id}`}
                      className="block p-2.5 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Alert #{alert.id} · {alert.source.toUpperCase()}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-500/15 text-slate-300 border border-slate-500/30">
                          NO SEQUENCE
                        </span>
                      </div>
                      <p className="text-xs font-medium truncate">{alert.title}</p>
                      <p className="text-[11px] font-mono text-muted-foreground mt-0.5">
                        {alert.srcIp || 'unknown'} → {alert.destIp || 'unknown'}
                      </p>
                    </Link>
                  ))}
                  {uncorrelatedAlerts.length === 0 && (
                    <p className="text-xs text-muted-foreground">No isolated alerts in recent history.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      ) : (
      <Card className="border-card-border bg-card">
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search incidents..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                data-testid="input-search-incidents"
              />
            </div>
            <Select value={priority} onValueChange={(v) => setPriority(v as GetIncidentsPriority | 'all')}>
              <SelectTrigger className="w-full md:w-40" data-testid="select-priority">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priority</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => setStatus(v as GetIncidentsStatus | 'all')}>
              <SelectTrigger className="w-full md:w-40" data-testid="select-status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="investigating">Investigating</SelectItem>
                <SelectItem value="contained">Contained</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="closed">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">Loading incidents...</div>
          ) : data && data.data.length > 0 ? (
            <div className="space-y-2">
              {data.data.map((incident) => (
                <Link
                  key={incident.id}
                  href={`/incidents/${incident.id}`}
                  className="block p-4 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                  data-testid={`link-incident-${incident.id}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-xs text-muted-foreground">
                          {incident.incidentNumber}
                        </span>
                        <SeverityBadge severity={incident.priority as 'critical' | 'high' | 'medium' | 'low'} />
                        <StatusBadge status={incident.status} />
                      </div>
                      <h3 className="font-semibold text-sm mb-1 truncate">{incident.title}</h3>
                      {incident.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {incident.description}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                        {incident.assigneeName && (
                          <span>
                            <span className="text-muted-foreground/70">Assigned:</span>{' '}
                            {incident.assigneeName}
                          </span>
                        )}
                        {incident.resolvedAt && (
                          <span>
                            <span className="text-muted-foreground/70">Resolved:</span>{' '}
                            {format(new Date(incident.resolvedAt), 'MMM dd, h:mm a')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(incident.createdAt), 'MMM dd, h:mm a')}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No incidents found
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
      )}
    </motion.div>
  );
}
