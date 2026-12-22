import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Search,
  Plus,
  Server,
  CheckCircle,
  XCircle,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  Radio,
  Terminal,
  Activity,
  AlertTriangle,
  Flame,
  Globe,
  Trash2,
  Lock,
  Layers,
  ChevronRight,
  ExternalLink,
  Laptop,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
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
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { StatusBadge } from '@/components/status-badge';
import { RiskScoreBar } from '@/components/risk-score-bar';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/auth-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface Asset {
  id: number;
  hostname: string;
  ipAddress: string;
  operatingSystem: string | null;
  status: 'online' | 'offline' | 'at_risk';
  riskScore: number;
  agentInstalled: boolean;
  openServices: string[] | null;
  lastSeen: string | null;
  createdAt: string;
}

interface AssetDetailsResponse {
  asset: Asset;
  recentAlerts: Array<{
    id: number;
    title: string;
    description: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    status: string;
    source: string;
    srcIp: string;
    destIp: string;
    destPort?: number;
    createdAt: string;
  }>;
  stats: {
    totalAlerts: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

export default function AssetsPage() {
  const { user, token } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'online' | 'offline' | 'at_risk'>('all');
  const [page, setPage] = useState(1);

  // Drawer & Dialog State
  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  // New Asset Form State
  const [newHostname, setNewHostname] = useState('');
  const [newIp, setNewIp] = useState('');
  const [newOs, setNewOs] = useState('Ubuntu 22.04 LTS');
  const [newServices, setNewServices] = useState('SSH 22, HTTP 80');
  const [newAgentInstalled, setNewAgentInstalled] = useState(true);

  // Query Summary
  const { data: summary } = useQuery<{
    online: number;
    offline: number;
    atRisk: number;
    avgRiskScore: number;
  }>({
    queryKey: ['assets-summary'],
    queryFn: async () => {
      const res = await fetch('/api/assets/summary', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch summary');
      return res.json();
    },
    enabled: !!token,
    refetchInterval: 15000,
  });

  // Query Assets List
  const { data: assetsData, isLoading, refetch } = useQuery<{
    data: Asset[];
    total: number;
    page: number;
    limit: number;
  }>({
    queryKey: ['assets', search, status, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
      });
      if (search) params.append('search', search);
      if (status !== 'all') params.append('status', status);

      const res = await fetch(`/api/assets?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch assets');
      return res.json();
    },
    enabled: !!token,
  });

  // Query Selected Asset Details
  const { data: assetDetails, isLoading: isLoadingDetails, refetch: refetchDetails } = useQuery<AssetDetailsResponse>({
    queryKey: ['asset-details', selectedAssetId],
    queryFn: async () => {
      if (!selectedAssetId) return null as any;
      const res = await fetch(`/api/assets/${selectedAssetId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to fetch asset details');
      return res.json();
    },
    enabled: !!token && selectedAssetId !== null,
  });

  // Auto-Discovery Mutation
  const autoDiscoverMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/assets/auto-discover', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (!res.ok) throw new Error('Auto-discovery failed');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Auto-discovery completed');
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['assets-summary'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to auto-discover network hosts');
    },
  });

  // Register New Asset Mutation
  const registerMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          hostname: newHostname,
          ipAddress: newIp,
          operatingSystem: newOs,
          agentInstalled: newAgentInstalled,
          openServices: newServices,
        }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to register host');
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success(`Host ${newHostname} (${newIp}) registered successfully.`);
      setIsRegisterOpen(false);
      setNewHostname('');
      setNewIp('');
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['assets-summary'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Registration failed');
    },
  });

  // Decommission Asset Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/assets/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to delete asset');
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Asset removed');
      setSelectedAssetId(null);
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['assets-summary'] });
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to remove asset');
    },
  });

  // Isolate Asset Mutation
  const isolateMutation = useMutation({
    mutationFn: async ({ id, isolated }: { id: number; isolated: boolean }) => {
      const res = await fetch(`/api/assets/${id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: isolated ? 'offline' : 'online',
        }),
      });
      if (!res.ok) throw new Error('Failed to update isolation state');
      return res.json();
    },
    onSuccess: (updated) => {
      toast.success(`Host status updated to: ${updated.status}`);
      refetchDetails();
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      queryClient.invalidateQueries({ queryKey: ['assets-summary'] });
    },
  });

  const assets = assetsData?.data || [];
  const totalAssets = assetsData?.total || 0;
  const agentCount = assets.filter((a) => a.agentInstalled).length;
  const agentCoveragePct = totalAssets > 0 ? Math.round((agentCount / totalAssets) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Asset & Endpoint Inventory</h1>
            <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
              SOC Monitored Hosts
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Live telemetry, threat exposure scores, and Wazuh EDR agent status across physical servers, VMs, and corporate laptops.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => autoDiscoverMutation.mutate()}
            disabled={autoDiscoverMutation.isPending}
            className="border-primary/30 hover:border-primary text-primary hover:bg-primary/10 gap-1.5"
          >
            <Radio className={`w-4 h-4 ${autoDiscoverMutation.isPending ? 'animate-pulse text-amber-500' : ''}`} />
            {autoDiscoverMutation.isPending ? 'Scanning Network Alerts...' : 'Auto-Discover from Alerts'}
          </Button>

          <Button
            size="sm"
            onClick={() => setIsRegisterOpen(true)}
            className="gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" />
            Register Host
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              refetch();
              queryClient.invalidateQueries({ queryKey: ['assets-summary'] });
            }}
            title="Refresh Inventory"
          >
            <RefreshCw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Endpoints</p>
              <h3 className="text-2xl font-bold mt-1">{totalAssets}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Monitored in inventory</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500">
              <Server className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">At-Risk Hosts</p>
              <h3 className="text-2xl font-bold mt-1 text-red-500">{summary?.atRisk ?? 0}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Active threat exposure</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-red-500/10 flex items-center justify-center text-red-500">
              <ShieldAlert className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">EDR Coverage</p>
              <h3 className="text-2xl font-bold mt-1 text-emerald-500">{agentCoveragePct}%</h3>
              <p className="text-xs text-muted-foreground mt-0.5">{agentCount} of {totalAssets} hosts protected</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500">
              <ShieldCheck className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card/60 backdrop-blur">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Avg Risk Score</p>
              <h3 className="text-2xl font-bold mt-1 text-amber-500">{summary?.avgRiskScore ?? 0}/100</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Global network vulnerability</p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500">
              <Activity className="w-6 h-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Assets Table Card */}
      <Card className="border-card-border bg-card">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search by hostname, IP address, or OS..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as any)}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="Status Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="at_risk">At Risk</SelectItem>
                <SelectItem value="offline">Offline / Isolated</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground flex flex-col items-center justify-center gap-2">
              <RefreshCw className="w-6 h-6 animate-spin text-primary" />
              <span>Loading enterprise asset inventory...</span>
            </div>
          ) : assets.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-3 font-semibold text-muted-foreground">Endpoint / Host</th>
                    <th className="pb-3 font-semibold text-muted-foreground">IP Address</th>
                    <th className="pb-3 font-semibold text-muted-foreground">OS Environment</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Status</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Risk Score</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Wazuh EDR</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Open Services</th>
                    <th className="pb-3 font-semibold text-muted-foreground text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((asset) => {
                    const isVictim = asset.ipAddress === '192.168.56.3';
                    const isAttacker = asset.ipAddress === '192.168.56.106';

                    return (
                      <tr
                        key={asset.id}
                        onClick={() => setSelectedAssetId(asset.id)}
                        className={`border-b border-border/50 hover:bg-muted/40 cursor-pointer transition-colors ${
                          selectedAssetId === asset.id ? 'bg-primary/5' : ''
                        }`}
                      >
                        <td className="py-3 font-medium">
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded-lg ${
                              isVictim
                                ? 'bg-blue-500/20 text-blue-400'
                                : isAttacker
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-muted text-muted-foreground'
                            }`}>
                              {asset.operatingSystem?.toLowerCase().includes('windows') ? (
                                <Laptop className="w-4 h-4" />
                              ) : (
                                <Server className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-foreground flex items-center gap-1.5">
                                {asset.hostname}
                                {isVictim && (
                                  <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-blue-500/10 text-blue-400 border-blue-500/30">
                                    LAB VICTIM
                                  </Badge>
                                )}
                                {isAttacker && (
                                  <Badge variant="outline" className="text-[10px] py-0 px-1.5 bg-red-500/10 text-red-400 border-red-500/30">
                                    RED TEAM BOX
                                  </Badge>
                                )}
                              </div>
                              <span className="text-xs text-muted-foreground">ID: #{asset.id}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 font-mono text-xs text-foreground/90">
                          {asset.ipAddress}
                        </td>

                        <td className="py-3 text-xs">
                          {asset.operatingSystem || <span className="text-muted-foreground">Unknown</span>}
                        </td>

                        <td className="py-3">
                          <StatusBadge status={asset.status} />
                        </td>

                        <td className="py-3">
                          <div className="w-28 space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className={`font-semibold ${
                                asset.riskScore >= 75
                                  ? 'text-red-500'
                                  : asset.riskScore >= 50
                                  ? 'text-amber-500'
                                  : 'text-emerald-500'
                              }`}>
                                {asset.riskScore}
                              </span>
                              <span className="text-[10px] text-muted-foreground">/100</span>
                            </div>
                            <Progress
                              value={asset.riskScore}
                              className={`h-1.5 ${
                                asset.riskScore >= 75
                                  ? '[&>div]:bg-red-500'
                                  : asset.riskScore >= 50
                                  ? '[&>div]:bg-amber-500'
                                  : '[&>div]:bg-emerald-500'
                              }`}
                            />
                          </div>
                        </td>

                        <td className="py-3">
                          {asset.agentInstalled ? (
                            <Badge variant="outline" className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-[11px] gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              Active
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-[11px] gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              Unmanaged
                            </Badge>
                          )}
                        </td>

                        <td className="py-3">
                          <div className="flex flex-wrap gap-1 max-w-[160px]">
                            {asset.openServices && asset.openServices.length > 0 ? (
                              asset.openServices.slice(0, 2).map((s, idx) => (
                                <span
                                  key={idx}
                                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border/40"
                                >
                                  {s}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                            {asset.openServices && asset.openServices.length > 2 && (
                              <span className="text-[10px] text-muted-foreground font-mono">
                                +{asset.openServices.length - 2}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-primary hover:text-primary hover:bg-primary/10 gap-1 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedAssetId(asset.id);
                            }}
                          >
                            Details
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-16 text-muted-foreground space-y-3">
              <Server className="w-10 h-10 mx-auto text-muted-foreground/40" />
              <p className="text-base font-medium">No assets registered yet</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Click "Auto-Discover from Alerts" to automatically provision your monitored Ubuntu victim and network endpoints directly from Suricata IDS and Wazuh logs.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => autoDiscoverMutation.mutate()}
                className="mt-2 text-primary border-primary/30"
              >
                Run Network Auto-Discovery
              </Button>
            </div>
          )}

          {/* Pagination */}
          {totalAssets > 20 && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-border">
              <span className="text-xs text-muted-foreground">
                Showing {assets.length} of {totalAssets} assets
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground px-2">
                  Page {page} of {Math.ceil(totalAssets / 20)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= Math.ceil(totalAssets / 20)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Asset Details Drawer */}
      <Sheet open={selectedAssetId !== null} onOpenChange={(open) => !open && setSelectedAssetId(null)}>
        <SheetContent className="sm:max-w-xl w-full overflow-y-auto">
          {isLoadingDetails || !assetDetails ? (
            <div className="py-24 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <RefreshCw className="w-6 h-6 animate-spin text-primary" />
              <span>Fetching endpoint security posture...</span>
            </div>
          ) : (
            <div className="space-y-6 mt-4">
              <SheetHeader className="text-left border-b border-border pb-4">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="text-xs font-mono uppercase">
                    Host #{assetDetails.asset.id}
                  </Badge>
                  <StatusBadge status={assetDetails.asset.status} />
                </div>
                <SheetTitle className="text-2xl font-bold flex items-center gap-2 mt-2">
                  <Server className="w-5 h-5 text-primary" />
                  {assetDetails.asset.hostname}
                </SheetTitle>
                <SheetDescription className="font-mono text-xs">
                  IP: {assetDetails.asset.ipAddress} • {assetDetails.asset.operatingSystem || 'Unknown OS'}
                </SheetDescription>
              </SheetHeader>

              {/* Threat Posture Card */}
              <div className="p-4 rounded-xl border border-card-border bg-card/60 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Host Risk Score
                  </span>
                  <span className={`text-lg font-bold ${
                    assetDetails.asset.riskScore >= 75
                      ? 'text-red-500'
                      : assetDetails.asset.riskScore >= 50
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}>
                    {assetDetails.asset.riskScore} / 100
                  </span>
                </div>
                <Progress
                  value={assetDetails.asset.riskScore}
                  className={`h-2 ${
                    assetDetails.asset.riskScore >= 75
                      ? '[&>div]:bg-red-500'
                      : assetDetails.asset.riskScore >= 50
                      ? '[&>div]:bg-amber-500'
                      : '[&>div]:bg-emerald-500'
                  }`}
                />
                <div className="grid grid-cols-4 gap-2 pt-2 border-t border-border/50 text-center">
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Critical</span>
                    <span className="text-xs font-bold text-red-500">{assetDetails.stats.critical}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">High</span>
                    <span className="text-xs font-bold text-amber-500">{assetDetails.stats.high}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Medium</span>
                    <span className="text-xs font-bold text-blue-500">{assetDetails.stats.medium}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground block">Total Alerts</span>
                    <span className="text-xs font-bold">{assetDetails.stats.totalAlerts}</span>
                  </div>
                </div>
              </div>

              {/* Host Specifications */}
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Host Specifications & Services
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground block text-[11px]">Wazuh EDR Status</span>
                    <span className="font-semibold text-foreground flex items-center gap-1.5 mt-0.5">
                      {assetDetails.asset.agentInstalled ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                          Agent Active & Reporting
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                          Agent Missing / Passive
                        </>
                      )}
                    </span>
                  </div>

                  <div className="p-3 rounded-lg bg-muted/40 border border-border/60">
                    <span className="text-muted-foreground block text-[11px]">Last Activity Seen</span>
                    <span className="font-semibold text-foreground mt-0.5 block">
                      {assetDetails.asset.lastSeen
                        ? format(new Date(assetDetails.asset.lastSeen), 'MMM dd, yyyy, h:mm a')
                        : 'Never'}
                    </span>
                  </div>
                </div>

                {/* Open Services Badges */}
                <div className="p-3 rounded-lg bg-muted/40 border border-border/60 space-y-1.5">
                  <span className="text-muted-foreground block text-[11px]">Detected Listening Ports / Services</span>
                  <div className="flex flex-wrap gap-1.5">
                    {assetDetails.asset.openServices && assetDetails.asset.openServices.length > 0 ? (
                      assetDetails.asset.openServices.map((service, idx) => (
                        <Badge key={idx} variant="secondary" className="font-mono text-xs">
                          {service}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">No open ports cataloged</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Live Alerts Stream Targeting this Host */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-primary" />
                    Correlated Security Alerts ({assetDetails.recentAlerts.length})
                  </h4>
                </div>

                {assetDetails.recentAlerts.length > 0 ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {assetDetails.recentAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className="p-3 rounded-lg border border-border bg-card/80 text-xs space-y-1 hover:border-primary/50 transition-colors"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-foreground truncate max-w-[280px]">
                            {alert.title}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[10px] capitalize ${
                              alert.severity === 'critical'
                                ? 'bg-red-500/10 text-red-500 border-red-500/30'
                                : alert.severity === 'high'
                                ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                : 'bg-blue-500/10 text-blue-500 border-blue-500/30'
                            }`}
                          >
                            {alert.severity}
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
                          <span>
                            {alert.srcIp} ➔ {alert.destIp}
                            {alert.destPort ? `:${alert.destPort}` : ''}
                          </span>
                          <span>{format(new Date(alert.createdAt), 'MMM dd, h:mm a')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-muted/30 border border-border text-center text-xs text-muted-foreground">
                    No active threat alerts directly targeted at this host.
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-border space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  SOC Response Actions
                </h4>
                <div className="flex gap-2">
                  <Button
                    variant={assetDetails.asset.status === 'offline' ? 'outline' : 'destructive'}
                    size="sm"
                    className="flex-1 text-xs"
                    onClick={() =>
                      isolateMutation.mutate({
                        id: assetDetails.asset.id,
                        isolated: assetDetails.asset.status !== 'offline',
                      })
                    }
                    disabled={isolateMutation.isPending}
                  >
                    {assetDetails.asset.status === 'offline' ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                        Restore Host to Network
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 mr-1.5" />
                        Isolate Host from Network
                      </>
                    )}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10 text-xs"
                    onClick={() => {
                      if (confirm(`Are you sure you want to decommission '${assetDetails.asset.hostname}'?`)) {
                        deleteMutation.mutate(assetDetails.asset.id);
                      }
                    }}
                    disabled={deleteMutation.isPending}
                  >
                    <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                    Decommission
                  </Button>
                </div>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Register Host Dialog */}
      <Dialog open={isRegisterOpen} onOpenChange={setIsRegisterOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Register Network Host</DialogTitle>
            <DialogDescription>
              Add an enterprise workstation, server, or cloud node to the SmartSOC monitoring database.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="reg-hostname">Hostname</Label>
              <Input
                id="reg-hostname"
                placeholder="e.g. finance-laptop-04 or db-master-srv"
                value={newHostname}
                onChange={(e) => setNewHostname(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-ip">IP Address</Label>
              <Input
                id="reg-ip"
                placeholder="e.g. 192.168.1.150 or 10.0.4.22"
                value={newIp}
                onChange={(e) => setNewIp(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-os">Operating System</Label>
              <Select value={newOs} onValueChange={setNewOs}>
                <SelectTrigger id="reg-os">
                  <SelectValue placeholder="Select Operating System" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Ubuntu 22.04 LTS">Ubuntu 22.04 LTS (Linux)</SelectItem>
                  <SelectItem value="Debian 12">Debian 12</SelectItem>
                  <SelectItem value="Windows 11 Pro">Windows 11 Pro (Workstation)</SelectItem>
                  <SelectItem value="Windows Server 2022">Windows Server 2022</SelectItem>
                  <SelectItem value="macOS Sonoma">macOS Sonoma</SelectItem>
                  <SelectItem value="Kali Linux">Kali Linux</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-services">Open Ports / Services (comma-separated)</Label>
              <Input
                id="reg-services"
                placeholder="e.g. SSH 22, HTTP 80, RDP 3389"
                value={newServices}
                onChange={(e) => setNewServices(e.target.value)}
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="reg-agent"
                checked={newAgentInstalled}
                onChange={(e) => setNewAgentInstalled(e.target.checked)}
                className="rounded border-border text-primary focus:ring-primary w-4 h-4 cursor-pointer"
              />
              <Label htmlFor="reg-agent" className="text-xs cursor-pointer font-normal">
                Wazuh EDR agent is installed and running on this host
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRegisterOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => registerMutation.mutate()}
              disabled={!newHostname || !newIp || registerMutation.isPending}
            >
              {registerMutation.isPending ? 'Registering...' : 'Register Endpoint'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
