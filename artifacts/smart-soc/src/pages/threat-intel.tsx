import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, ShieldAlert } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { useLookupThreatIntel, ThreatLookupInputType, ThreatIntelResult } from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

export default function ThreatIntelPage() {
  const [lookupValue, setLookupValue] = useState('');
  const [lookupType, setLookupType] = useState<ThreatLookupInputType>('ip');
  const [result, setResult] = useState<ThreatIntelResult | null>(null);

  const lookupMutation = useLookupThreatIntel();

  const handleLookup = () => {
    if (!lookupValue.trim()) {
      toast.error('Please enter a value to lookup');
      return;
    }

    lookupMutation.mutate(
      { data: { value: lookupValue, type: lookupType } },
      {
        onSuccess: (data) => {
          setResult(data);
          toast.success('Lookup complete');
        },
        onError: () => {
          toast.error('Lookup failed');
          setResult(null);
        },
      }
    );
  };

  const riskColors = {
    critical: 'text-red-500 border-red-500/30',
    high: 'text-amber-500 border-amber-500/30',
    medium: 'text-yellow-500 border-yellow-500/30',
    low: 'text-blue-500 border-blue-500/30',
    clean: 'text-green-500 border-green-500/30',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Threat Intelligence</h1>
        <p className="text-muted-foreground mt-1">
          Lookup IPs, domains, hashes, and URLs
        </p>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Threat Lookup</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <Label htmlFor="lookup-value">Value</Label>
              <Input
                id="lookup-value"
                placeholder="Enter IP, domain, hash, or URL..."
                value={lookupValue}
                onChange={(e) => setLookupValue(e.target.value)}
                data-testid="input-lookup-value"
              />
            </div>
            <div>
              <Label htmlFor="lookup-type">Type</Label>
              <Select value={lookupType} onValueChange={(v) => setLookupType(v as ThreatLookupInputType)}>
                <SelectTrigger id="lookup-type" data-testid="select-lookup-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ip">IP Address</SelectItem>
                  <SelectItem value="domain">Domain</SelectItem>
                  <SelectItem value="hash">Hash</SelectItem>
                  <SelectItem value="url">URL</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button
            onClick={handleLookup}
            disabled={lookupMutation.isPending}
            className="w-full"
            data-testid="button-lookup"
          >
            <Search className="w-4 h-4 mr-2" />
            {lookupMutation.isPending ? 'Looking up...' : 'Lookup'}
          </Button>
        </CardContent>
      </Card>

      {result && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className="border-card-border bg-card">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">Lookup Results</CardTitle>
                <Badge
                  variant="outline"
                  className={`uppercase text-sm font-semibold ${riskColors[result.riskLevel]}`}
                >
                  {result.riskLevel}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <span className="text-sm text-muted-foreground block mb-1">Value</span>
                  <span className="font-mono text-sm break-all">{result.value}</span>
                </div>
                <div>
                  <span className="text-sm text-muted-foreground block mb-1">Type</span>
                  <span className="text-sm uppercase">{result.type}</span>
                </div>
                {result.country && (
                  <div>
                    <span className="text-sm text-muted-foreground block mb-1">Country</span>
                    <span className="text-sm">{result.country}</span>
                  </div>
                )}
                {result.asn && (
                  <div>
                    <span className="text-sm text-muted-foreground block mb-1">ASN</span>
                    <span className="text-sm font-mono">{result.asn}</span>
                  </div>
                )}
                {result.reputation !== undefined && result.reputation !== null && (
                  <div>
                    <span className="text-sm text-muted-foreground block mb-1">Reputation</span>
                    <span className="text-sm font-semibold">{result.reputation}/100</span>
                  </div>
                )}
                <div>
                  <span className="text-sm text-muted-foreground block mb-1">Malicious</span>
                  <span className={`text-sm font-semibold ${result.isMalicious ? 'text-red-500' : 'text-green-500'}`}>
                    {result.isMalicious ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>

              {result.tags && result.tags.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground block mb-2">Tags</span>
                  <div className="flex flex-wrap gap-2">
                    {result.tags.map((tag, idx) => (
                      <Badge key={idx} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {result.sources && result.sources.length > 0 && (
                <div>
                  <span className="text-sm text-muted-foreground block mb-3">Threat Sources</span>
                  <div className="space-y-3">
                    {result.sources.map((source, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-lg bg-muted/30 border border-border"
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-sm">{source.name}</span>
                          <Badge variant="outline" className="text-xs">
                            {source.riskLevel}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{source.details}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}
    </motion.div>
  );
}
