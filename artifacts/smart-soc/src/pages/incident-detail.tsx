import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, Link } from 'wouter';
import { ArrowLeft, Plus, FileDown, Sparkles } from 'lucide-react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';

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
  useSuggestIncidentResponse,
  getGetIncidentQueryKey,
  IncidentUpdateStatus,
  IncidentUpdatePriority,
} from '@workspace/api-client-react';

import { StatusBadge } from '@/components/status-badge';
import { SeverityBadge } from '@/components/severity-badge';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';

export default function IncidentDetailPage() {
  const params = useParams();
  const incidentId = params.id ? Number(params.id) : null;
  const queryClient = useQueryClient();

  const { data: incident, isLoading } = useGetIncident(incidentId!, {
    query: {
      queryKey: getGetIncidentQueryKey(incidentId!),
      enabled: !!incidentId,
    },
  });

  const updateMutation = useUpdateIncident();
  const addNoteMutation = useAddIncidentNote();
  const suggestResponseMutation = useSuggestIncidentResponse();

  const [newNote, setNewNote] = useState('');
  const [resolution, setResolution] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);

  const handleStatusChange = (status: IncidentUpdateStatus) => {
    if (!incidentId) return;

    updateMutation.mutate(
      {
        id: incidentId,
        data: { status },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getGetIncidentQueryKey(incidentId),
          });

          toast.success('Incident status updated');
        },
        onError: () => {
          toast.error('Failed to update incident status');
        },
      },
    );
  };

  const handlePriorityChange = (priority: IncidentUpdatePriority) => {
    if (!incidentId) return;

    updateMutation.mutate(
      {
        id: incidentId,
        data: { priority },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({
            queryKey: getGetIncidentQueryKey(incidentId),
          });

          toast.success('Incident priority updated');
        },
        onError: () => {
          toast.error('Failed to update incident priority');
        },
      },
    );
  };

  const handleAddNote = () => {
    if (!incidentId || !newNote.trim()) return;

    addNoteMutation.mutate(
      {
        id: incidentId,
        data: {
          content: newNote.trim(),
        },
      },
      {
        onSuccess: () => {
          setNewNote('');

          queryClient.invalidateQueries({
            queryKey: getGetIncidentQueryKey(incidentId),
          });

          toast.success('Note added');
        },
        onError: () => {
          toast.error('Failed to add note');
        },
      },
    );
  };

  const handleResolve = () => {
    if (!incidentId || !resolution.trim()) {
      toast.error('Please enter a resolution');
      return;
    }

    updateMutation.mutate(
      {
        id: incidentId,
        data: {
          status: 'resolved',
          resolution: resolution.trim(),
        },
      },
      {
        onSuccess: () => {
          setResolution('');

          queryClient.invalidateQueries({
            queryKey: getGetIncidentQueryKey(incidentId),
          });

          toast.success('Incident resolved');
        },
        onError: () => {
          toast.error('Failed to resolve incident');
        },
      },
    );
  };

  const handleSuggestResponse = () => {
    if (!incidentId) return;

    suggestResponseMutation.mutate(
      { incidentId },
      {
        onSuccess: (data) => {
          setAiResponse(data.explanation);
          toast.success('AI response recommendations generated');
        },
        onError: () => {
          toast.error('Failed to generate AI response recommendations');
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-muted-foreground">
          Loading incident...
        </div>
      </div>
    );
  }

  if (!incident) {
    return (
      <div className="space-y-4">
        <Link href="/incidents">
          <Button variant="ghost">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Incidents
          </Button>
        </Link>

        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              Incident not found.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <Link href="/incidents">
            <Button
              variant="ghost"
              size="icon"
              data-testid="button-back"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>

          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {incident.incidentNumber}
            </h1>

            <p className="mt-1 text-muted-foreground">
              {incident.title}
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleSuggestResponse}
            disabled={suggestResponseMutation.isPending}
          >
            <Sparkles className="mr-2 h-4 w-4" />

            {suggestResponseMutation.isPending
              ? 'Analyzing Incident...'
              : 'AI Suggest Response'}
          </Button>

          <Button
            variant="outline"
            data-testid="button-export"
          >
            <FileDown className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* LEFT COLUMN */}
          <div className="space-y-6 lg:col-span-2">

            {/* Incident Details */}
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Incident Details
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Priority + Status */}
                <div className="flex items-center gap-2">
                  <SeverityBadge
                    severity={
                      incident.priority as
                        | 'critical'
                        | 'high'
                        | 'medium'
                        | 'low'
                    }
                  />

                  <StatusBadge status={incident.status} />
                </div>

                {/* Description */}
                {incident.description && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">
                      Description
                    </h3>

                    <p className="text-sm text-muted-foreground">
                      {incident.description}
                    </p>
                  </div>
                )}

                {/* Incident Metadata */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">
                      Alert ID
                    </span>

                    <p className="mt-1 font-mono">
                      {incident.alertId || '—'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Assigned To
                    </span>

                    <p className="mt-1">
                      {incident.assigneeName ||
                        incident.assignedTo ||
                        'Unassigned'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Created
                    </span>

                    <p className="mt-1">
                      {incident.createdAt
                        ? format(
                            new Date(incident.createdAt),
                            'PPpp',
                          )
                        : '—'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Updated
                    </span>

                    <p className="mt-1">
                      {incident.updatedAt
                        ? format(
                            new Date(incident.updatedAt),
                            'PPpp',
                          )
                        : '—'}
                    </p>
                  </div>

                  <div>
                    <span className="text-muted-foreground">
                      Resolved
                    </span>

                    <p className="mt-1">
                      {incident.resolvedAt
                        ? format(
                            new Date(incident.resolvedAt),
                            'PPpp',
                          )
                        : '—'}
                    </p>
                  </div>
                </div>

                {/* Resolution */}
                {incident.resolution && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">
                      Resolution
                    </h3>

                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {incident.resolution}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* AI RESPONSE */}
            {aiResponse && (
              <Card className="border-primary/30 border-card-border bg-card">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base font-semibold">
                    <Sparkles className="h-4 w-4 text-primary" />
                    AI Incident Response Recommendations
                  </CardTitle>
                </CardHeader>

                <CardContent>
                  <div className="whitespace-pre-wrap text-sm leading-6">
                    {aiResponse}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Investigation Notes */}
            {incident.notes &&
              incident.notes.length > 0 && (
                <Card className="border-card-border bg-card">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">
                      Investigation Notes
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    {incident.notes.map((note, index) => (
                      <div
                        key={note.id ?? index}
                        className="rounded-lg border border-border bg-muted/30 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-semibold">
                            {note.authorName || 'SOC Analyst'}
                          </span>

                          <span className="text-xs text-muted-foreground">
                            {note.createdAt
                              ? format(
                                  new Date(note.createdAt),
                                  'PPpp',
                                )
                              : ''}
                          </span>
                        </div>

                        <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                          {note.content}
                        </p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

            {/* Timeline */}
            {incident.timeline &&
              incident.timeline.length > 0 && (
                <Card className="border-card-border bg-card">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">
                      Timeline
                    </CardTitle>
                  </CardHeader>

                  <CardContent>
                    <div className="space-y-3">
                      {incident.timeline.map((event) => (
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

          {/* RIGHT COLUMN */}
          <div className="space-y-6">

            {/* Actions */}
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Actions
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-4">

                {/* Status */}
                <div>
                  <label className="mb-2 block text-sm text-muted-foreground">
                    Update Status
                  </label>

                  <Select
                    value={incident.status}
                    onValueChange={(value) =>
                      handleStatusChange(
                        value as IncidentUpdateStatus,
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

                      <SelectItem value="investigating">
                        Investigating
                      </SelectItem>

                      <SelectItem value="contained">
                        Contained
                      </SelectItem>

                      <SelectItem value="resolved">
                        Resolved
                      </SelectItem>

                      <SelectItem value="closed">
                        Closed
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Priority */}
                <div>
                  <label className="mb-2 block text-sm text-muted-foreground">
                    Update Priority
                  </label>

                  <Select
                    value={incident.priority}
                    onValueChange={(value) =>
                      handlePriorityChange(
                        value as IncidentUpdatePriority,
                      )
                    }
                    disabled={updateMutation.isPending}
                  >
                    <SelectTrigger data-testid="select-update-priority">
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="critical">
                        Critical
                      </SelectItem>

                      <SelectItem value="high">
                        High
                      </SelectItem>

                      <SelectItem value="medium">
                        Medium
                      </SelectItem>

                      <SelectItem value="low">
                        Low
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Add Note */}
            <Card className="border-card-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Add Note
                </CardTitle>
              </CardHeader>

              <CardContent className="space-y-3">
                <Textarea
                  placeholder="Investigation findings, next steps..."
                  value={newNote}
                  onChange={(e) =>
                    setNewNote(e.target.value)
                  }
                  rows={4}
                  data-testid="input-new-note"
                />

                <Button
                  className="w-full"
                  onClick={handleAddNote}
                  disabled={
                    !newNote.trim() ||
                    addNoteMutation.isPending
                  }
                  data-testid="button-add-note"
                >
                  <Plus className="mr-2 h-4 w-4" />

                  {addNoteMutation.isPending
                    ? 'Adding...'
                    : 'Add Note'}
                </Button>
              </CardContent>
            </Card>

            {/* Resolve Incident */}
            {incident.status !== 'resolved' &&
              incident.status !== 'closed' && (
                <Card className="border-card-border bg-card">
                  <CardHeader>
                    <CardTitle className="text-base font-semibold">
                      Resolve Incident
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <Textarea
                      placeholder="Describe the resolution..."
                      value={resolution}
                      onChange={(e) =>
                        setResolution(e.target.value)
                      }
                      rows={4}
                      data-testid="input-resolution"
                    />

                    <Button
                      className="w-full"
                      onClick={handleResolve}
                      disabled={
                        !resolution.trim() ||
                        updateMutation.isPending
                      }
                      data-testid="button-resolve"
                    >
                      {updateMutation.isPending
                        ? 'Resolving...'
                        : 'Mark as Resolved'}
                    </Button>
                  </CardContent>
                </Card>
              )}
          </div>
        </div>

       
      </motion.div>
    </div>
  );
}