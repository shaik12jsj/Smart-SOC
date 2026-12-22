import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, Link } from 'wouter';
import { ArrowLeft, Plus, FileDown, Sparkles } from 'lucide-react';
import { MarkdownMessage } from '@/components/markdown-message';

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

  const handleExport = async () => {
    if (!incident) return;

    let logoDataUrl = '';
    try {
      const logoRes = await fetch('/logo.png');
      if (logoRes.ok) {
        const logoBlob = await logoRes.blob();
        logoDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () =>
            resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(logoBlob);
        });
      }
    } catch {
      logoDataUrl = '';
    }

    const escapeHtml = (str: string) =>
      str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const formatPlaybookHtml = (md: string) => {
      const escaped = escapeHtml(md);
      return escaped
        .replace(/```[a-zA-Z]*\n([\s\S]*?)```/g, '<pre class="code">$1</pre>')
        .replace(/^### (.*)$/gm, '<h3>$1</h3>')
        .replace(/^## (.*)$/gm, '<h4>$1</h4>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br/>');
    };

    const priority = (incident.priority || 'unknown').toUpperCase();
    const status = (incident.status || 'unknown').toUpperCase();
    const priorityColor =
      priority === 'CRITICAL'
        ? '#ef4444'
        : priority === 'HIGH'
        ? '#f97316'
        : priority === 'MEDIUM'
        ? '#eab308'
        : '#3b82f6';

    const notesHtml =
      incident.notes && incident.notes.length > 0
        ? `<div class="section"><h2>Investigation Notes</h2>${incident.notes
            .map((note) => {
              const ts = note.createdAt ? format(new Date(note.createdAt), 'PPpp') : '';
              return `<div class="item"><div class="item-head"><strong>${escapeHtml(
                note.authorName || 'SOC Analyst',
              )}</strong><span>${escapeHtml(ts)}</span></div><p>${escapeHtml(
                note.content || '',
              ).replace(/\n/g, '<br/>')}</p></div>`;
            })
            .join('')}</div>`
        : '';

    const timelineHtml =
      incident.timeline && incident.timeline.length > 0
        ? `<div class="section"><h2>Audit Timeline</h2>${incident.timeline
            .map((ev) => {
              const ts = ev.timestamp ? format(new Date(ev.timestamp), 'PPpp') : '';
              return `<div class="item"><div class="item-head"><strong>${escapeHtml(
                ev.action,
              )}${ev.userName ? ` by ${escapeHtml(ev.userName)}` : ''}</strong><span>${escapeHtml(
                ts,
              )}</span></div>${
                ev.description
                  ? `<p>${escapeHtml(ev.description).replace(/\n/g, '<br/>')}</p>`
                  : ''
              }</div>`;
            })
            .join('')}</div>`
        : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>SmartSOC Report - ${escapeHtml(incident.incidentNumber)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 32px; line-height: 1.6; }
  .container { max-width: 900px; margin: 0 auto; background: #111827; border: 1px solid #1f2937; border-radius: 14px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.4); }
  .header { padding: 24px 28px; background: linear-gradient(135deg, #0f172a, #1e293b); border-bottom: 1px solid #334155; display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
  .header-left { display: flex; align-items: center; gap: 16px; }
  .logo { width: 58px; height: 58px; border-radius: 14px; object-fit: cover; border: 1px solid rgba(56,189,248,0.35); flex-shrink: 0; }
  .footer { padding: 14px 28px; background: #0f172a; border-top: 1px solid #1f2937; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
  .brand { font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: #38bdf8; font-weight: 700; margin-bottom: 6px; }
  h1 { margin: 0; font-size: 24px; color: #f8fafc; }
  .subtitle { margin-top: 6px; color: #94a3b8; font-size: 14px; }
  .badges { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .badge { padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; border: 1px solid; }
  .print-btn { background: #2563eb; color: #fff; border: none; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .print-btn:hover { background: #1d4ed8; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; padding: 20px 28px; border-bottom: 1px solid #1f2937; background: #0f172a; }
  .meta-label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
  .meta-val { font-size: 13px; color: #f1f5f9; margin-top: 2px; font-family: ui-monospace, monospace; }
  .section { padding: 22px 28px; border-bottom: 1px solid #1f2937; }
  .section:last-child { border-bottom: none; }
  h2 { margin: 0 0 12px 0; font-size: 15px; text-transform: uppercase; letter-spacing: 0.05em; color: #38bdf8; }
  h3 { margin: 14px 0 8px 0; font-size: 16px; color: #f8fafc; }
  h4 { margin: 12px 0 6px 0; font-size: 13px; text-transform: uppercase; color: #94a3b8; }
  p { margin: 0; font-size: 14px; color: #cbd5e1; }
  .item { background: #0f172a; border: 1px solid #1e293b; border-radius: 8px; padding: 12px 14px; margin-bottom: 10px; }
  .item-head { display: flex; justify-content: space-between; font-size: 12px; color: #94a3b8; margin-bottom: 6px; }
  .item-head strong { color: #f8fafc; }
  code { background: #1e293b; color: #38bdf8; padding: 2px 6px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 12px; }
  pre.code { background: #020617; color: #34d399; border: 1px solid #1e293b; padding: 12px 14px; border-radius: 8px; overflow-x: auto; font-family: ui-monospace, monospace; font-size: 12px; margin: 10px 0; }
  @media print { body { background: #fff; color: #111827; padding: 0; } .container { box-shadow: none; border-color: #cbd5e1; background: #fff; } .header, .grid, .item { background: #f8fafc; color: #111827; border-color: #e2e8f0; } h1, h3, .meta-val, .item-head strong { color: #0f172a; } p, .subtitle { color: #334155; } .print-btn { display: none; } }
</style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="header-left">
        ${
          logoDataUrl
            ? `<img class="logo" src="${logoDataUrl}" alt="SmartSOC Logo" />`
            : `<svg class="logo" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#091536"/><path d="M32 10L50 18V31C50 42.5 42.2 52.1 32 55C21.8 52.1 14 42.5 14 31V18L32 10Z" stroke="#38bdf8" stroke-width="3.5"/><path d="M20 33H26L30 24L35 41L39 33H44" stroke="#4ade80" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        }
        <div>
          <div class="brand">SmartSOC • Incident Forensic Report</div>
          <h1>${escapeHtml(incident.incidentNumber)}</h1>
          <div class="subtitle">${escapeHtml(incident.title)}</div>
        </div>
      </div>
      <div class="badges">
        <span class="badge" style="color:${priorityColor};border-color:${priorityColor};background:${priorityColor}1a">${escapeHtml(priority)}</span>
        <span class="badge" style="color:#38bdf8;border-color:#38bdf8;background:#38bdf81a">${escapeHtml(status)}</span>
        <button class="print-btn" onclick="window.print()">Print / Save PDF</button>
      </div>
    </div>
    <div class="grid">
      <div><div class="meta-label">Linked Alert</div><div class="meta-val">${incident.alertId ? `#${incident.alertId}` : 'N/A'}</div></div>
      <div><div class="meta-label">Assigned To</div><div class="meta-val">${escapeHtml(String(incident.assigneeName || incident.assignedTo || 'Unassigned'))}</div></div>
      <div><div class="meta-label">Created</div><div class="meta-val">${incident.createdAt ? escapeHtml(format(new Date(incident.createdAt), 'PPpp')) : 'N/A'}</div></div>
      <div><div class="meta-label">Resolved</div><div class="meta-val">${incident.resolvedAt ? escapeHtml(format(new Date(incident.resolvedAt), 'PPpp')) : 'Pending'}</div></div>
    </div>
    <div class="section">
      <h2>Description & Risk Context</h2>
      <p>${escapeHtml(incident.description || 'No description provided.').replace(/\n/g, '<br/>')}</p>
    </div>
    ${incident.resolution ? `<div class="section"><h2>Resolution</h2><p>${escapeHtml(incident.resolution).replace(/\n/g, '<br/>')}</p></div>` : ''}
    ${aiResponse ? `<div class="section"><h2>AI Incident Response Playbook</h2><div>${formatPlaybookHtml(aiResponse)}</div></div>` : ''}
    ${notesHtml}
    ${timelineHtml}
    <div class="footer">
      <span>Generated by SmartSOC — AI-Powered Security Operations Center</span>
      <span>${escapeHtml(format(new Date(), 'PPpp'))}</span>
    </div>
  </div>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${incident.incidentNumber}-report.html`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${incident.incidentNumber} HTML report`);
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
            onClick={handleExport}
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

                    <p className="whitespace-pre-wrap text-sm text-muted-foreground leading-relaxed">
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
              <Card className="border-primary/40 border-card-border bg-card shadow-lg">
                <CardHeader className="pb-3 border-b border-border/50 bg-primary/5">
                  <CardTitle className="flex items-center gap-2 text-base font-semibold text-primary">
                    <Sparkles className="h-4 w-4" />
                    AI Incident Response Playbook
                  </CardTitle>
                </CardHeader>

                <CardContent className="pt-4">
                  <MarkdownMessage content={aiResponse} />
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
                              'h:mm:ss a',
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