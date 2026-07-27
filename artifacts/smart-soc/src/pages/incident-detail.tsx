import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, Link } from 'wouter';
import { ArrowLeft, Plus, FileDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useGetIncident,
  useUpdateIncident,
  useAddIncidentNote,
  getGetIncidentQueryKey,
  IncidentUpdateStatus,
  IncidentUpdatePriority,
} from '@workspace/api-client-react';
import { SeverityBadge } from '@/components/severity-badge';
import { StatusBadge } from '@/components/status-badge';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export default function IncidentDetailPage() {
  const params = useParams();
  const incidentId = params.id ? Number(params.id) : null;
  const queryClient = useQueryClient();

  const { data: incident, isLoading } = useGetIncident(incidentId!, {
    query: { enabled: !!incidentId },
  });

  const updateMutation = useUpdateIncident();
  const addNoteMutation = useAddIncidentNote();

  const [newNote, setNewNote] = useState('');
  const [resolution, setResolution] = useState('');

  const handleStatusChange = (status: IncidentUpdateStatus) => {
    if (!incidentId) return;
    updateMutation.mutate(
      { id: incidentId, data: { status } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetIncidentQueryKey(incidentId) });
          toast.success('Incident status updated');
        },
        onError: () => {
          toast.error('Failed to update status');
        },
      }
    );
  };

  const handlePriorityChange = (priority: IncidentUpdatePriority) => {
    if (!incidentId) return;
    updateMutation.mutate(
      { id: incidentId, data: { priority } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetIncidentQueryKey(incidentId) });
          toast.success('Incident priority updated');
        },
        onError: () => {
          toast.error('Failed to update priority');
        },
      }
    );
  };

  const handleAddNote = () => {
    if (!incidentId || !newNote.trim()) return;
    addNoteMutation.mutate(
      { id: incidentId, data: { content: newNote } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetIncidentQueryKey(incidentId) });
          setNewNote('');
          toast.success('Note added');
        },
        onError: () => {
          toast.error('Failed to add note');
        },
      }
    );
  };

  const handleResolve = () => {
    if (!incidentId || !resolution.trim()) return;
    updateMutation.mutate(
      { id: incidentId, data: { status: 'resolved', resolution } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetIncidentQueryKey(incidentId) });
          setResolution('');
          toast.success('Incident resolved');
        },
        onError: () => {
          toast.error('Failed to resolve incident');
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-muted-foreground">Loading incident...</div>
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="text-muted-foreground">Incident not found</div>
        <Link href="/incidents">
          <Button variant="outline">Back to Incidents</Button>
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
        <Link href="/incidents">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold tracking-tight">
            {incident.incidentNumber}
          </h1>
          <p className="text-muted-foreground mt-1">{incident.title}</p>
        </div>
        <Button variant="outline" data-testid="button-export">
          <FileDown className="w-4 h-4 mr-2" />
          Export
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Incident Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <SeverityBadge severity={incident.priority as 'critical' | 'high' | 'medium' | 'low'} />
                <StatusBadge status={incident.status} />
              </div>

              {incident.description && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Description</h3>
                  <p className="text-sm text-muted-foreground">{incident.description}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Created</span>
                  <p className="mt-1">{format(new Date(incident.createdAt), 'PPpp')}</p>
                </div>
                {incident.assigneeName && (
                  <div>
                    <span className="text-muted-foreground">Assigned To</span>
                    <p className="mt-1">{incident.assigneeName}</p>
                  </div>
                )}
                {incident.resolvedAt && (
                  <div>
                    <span className="text-muted-foreground">Resolved</span>
                    <p className="mt-1">{format(new Date(incident.resolvedAt), 'PPpp')}</p>
                  </div>
                )}
              </div>

              {incident.resolution && (
                <div>
                  <h3 className="text-sm font-semibold mb-2">Resolution</h3>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                    {incident.resolution}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {incident.notes && incident.notes.length > 0 && (
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Investigation Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {incident.notes.map((note) => (
                  <div
                    key={note.id}
                    className="p-3 rounded-lg bg-muted/30 border border-border"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold">{note.authorName || 'Unknown'}</span>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(note.createdAt), 'MMM dd, HH:mm')}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                      {note.content}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {incident.timeline && incident.timeline.length > 0 && (
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Timeline</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {incident.timeline.map((event) => (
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
                <Label className="text-sm text-muted-foreground mb-2 block">Update Status</Label>
                <Select value={incident.status} onValueChange={(v) => handleStatusChange(v as IncidentUpdateStatus)}>
                  <SelectTrigger data-testid="select-update-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="investigating">Investigating</SelectItem>
                    <SelectItem value="contained">Contained</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="closed">Closed</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-sm text-muted-foreground mb-2 block">Update Priority</Label>
                <Select value={incident.priority} onValueChange={(v) => handlePriorityChange(v as IncidentUpdatePriority)}>
                  <SelectTrigger data-testid="select-update-priority">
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
            </CardContent>
          </Card>

          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Add Note</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                placeholder="Investigation findings, next steps..."
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                rows={4}
                data-testid="input-new-note"
              />
              <Button
                className="w-full"
                onClick={handleAddNote}
                disabled={!newNote.trim() || addNoteMutation.isPending}
                data-testid="button-add-note"
              >
                <Plus className="w-4 h-4 mr-2" />
                {addNoteMutation.isPending ? 'Adding...' : 'Add Note'}
              </Button>
            </CardContent>
          </Card>

          {incident.status !== 'resolved' && incident.status !== 'closed' && (
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">Resolve Incident</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  placeholder="Describe the resolution..."
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  rows={4}
                  data-testid="input-resolution"
                />
                <Button
                  className="w-full"
                  variant="default"
                  onClick={handleResolve}
                  disabled={!resolution.trim() || updateMutation.isPending}
                  data-testid="button-resolve"
                >
                  {updateMutation.isPending ? 'Resolving...' : 'Mark as Resolved'}
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}
