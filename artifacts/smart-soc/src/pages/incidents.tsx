import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import { Search, Plus } from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useGetIncidents, useCreateIncident, GetIncidentsStatus, GetIncidentsPriority, IncidentInputPriority } from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { StatusBadge } from '@/components/status-badge';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export default function IncidentsPage() {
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
          <h1 className="text-3xl font-bold tracking-tight">Incidents</h1>
          <p className="text-muted-foreground mt-1">
            {data?.total || 0} total incidents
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
                            {format(new Date(incident.resolvedAt), 'MMM dd, HH:mm')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-xs text-muted-foreground whitespace-nowrap">
                      {format(new Date(incident.createdAt), 'MMM dd, HH:mm')}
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
    </motion.div>
  );
}
