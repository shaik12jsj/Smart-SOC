import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Plus, Server, CheckCircle, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useGetAssets, GetAssetsStatus } from '@workspace/api-client-react';
import { StatusBadge } from '@/components/status-badge';
import { RiskScoreBar } from '@/components/risk-score-bar';
import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';

export default function AssetsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<GetAssetsStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useGetAssets({
    search: search || undefined,
    status: status !== 'all' ? status : undefined,
    page,
    limit: 20,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Asset Inventory</h1>
          <p className="text-muted-foreground mt-1">
            {data?.total || 0} total assets
          </p>
        </div>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search assets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
                data-testid="input-search-assets"
              />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as GetAssetsStatus | 'all')}>
              <SelectTrigger className="w-full md:w-40" data-testid="select-status">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="offline">Offline</SelectItem>
                <SelectItem value="at_risk">At Risk</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12 text-muted-foreground">Loading assets...</div>
          ) : data && data.data.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-3 font-semibold text-muted-foreground">Hostname</th>
                    <th className="pb-3 font-semibold text-muted-foreground">IP Address</th>
                    <th className="pb-3 font-semibold text-muted-foreground">OS</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Status</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Risk Score</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Agent</th>
                    <th className="pb-3 font-semibold text-muted-foreground">Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {data.data.map((asset) => (
                    <tr
                      key={asset.id}
                      className="border-b border-border/50 hover:bg-muted/30"
                      data-testid={`row-asset-${asset.id}`}
                    >
                      <td className="py-3 font-medium">{asset.hostname}</td>
                      <td className="py-3 font-mono text-xs">{asset.ipAddress}</td>
                      <td className="py-3 text-xs">
                        {asset.operatingSystem || <span className="text-muted-foreground">-</span>}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={asset.status} />
                      </td>
                      <td className="py-3">
                        <div className="w-32">
                          <RiskScoreBar score={asset.riskScore} />
                        </div>
                      </td>
                      <td className="py-3">
                        {asset.agentInstalled ? (
                          <CheckCircle className="w-4 h-4 text-green-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-gray-500" />
                        )}
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {asset.lastSeen
                          ? format(new Date(asset.lastSeen), 'MMM dd, HH:mm')
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No assets found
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
