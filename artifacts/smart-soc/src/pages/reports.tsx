import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileText, Download, Plus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useGetReports, useGenerateReport, ReportInputType } from '@workspace/api-client-react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';

export default function ReportsPage() {
  const { data: reports } = useGetReports();
  const generateMutation = useGenerateReport();
  const queryClient = useQueryClient();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [reportType, setReportType] = useState<ReportInputType>('daily');

  const handleGenerate = () => {
    generateMutation.mutate(
      { data: { type: reportType } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['/api/reports'] });
          setIsDialogOpen(false);
          toast.success('Report generation started');
        },
        onError: () => {
          toast.error('Failed to generate report');
        },
      }
    );
  };

  const statusColors = {
    generating: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    ready: 'bg-green-500/20 text-green-300 border-green-500/30',
    failed: 'bg-red-500/20 text-red-300 border-red-500/30',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
          <p className="text-muted-foreground mt-1">
            Generate and download security reports
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-generate-report">
              <Plus className="w-4 h-4 mr-2" />
              Generate Report
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate New Report</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="report-type">Report Type</Label>
                <Select
                  value={reportType}
                  onValueChange={(v) => setReportType(v as ReportInputType)}
                >
                  <SelectTrigger id="report-type" data-testid="select-report-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="daily">Daily Summary</SelectItem>
                    <SelectItem value="weekly">Weekly Summary</SelectItem>
                    <SelectItem value="monthly">Monthly Summary</SelectItem>
                    <SelectItem value="incident">Incident Report</SelectItem>
                    <SelectItem value="executive">Executive Summary</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleGenerate}
                disabled={generateMutation.isPending}
                className="w-full"
                data-testid="button-confirm-generate"
              >
                {generateMutation.isPending ? 'Generating...' : 'Generate Report'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Generated Reports</CardTitle>
        </CardHeader>
        <CardContent>
          {reports && reports.length > 0 ? (
            <div className="space-y-3">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="p-4 rounded-lg border border-card-border hover:bg-muted/30 transition-colors"
                  data-testid={`report-${report.id}`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1">
                      <div className="w-10 h-10 bg-primary/20 rounded-lg flex items-center justify-center flex-shrink-0">
                        <FileText className="w-5 h-5 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-sm mb-1">{report.title}</h3>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary" className="text-xs uppercase">
                            {report.type}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={statusColors[report.status]}
                          >
                            {report.status}
                          </Badge>
                          <span>{format(new Date(report.createdAt), 'MMM dd, yyyy, h:mm a')}</span>
                        </div>
                      </div>
                    </div>
                    {report.status === 'ready' && report.fileUrl && (
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                        data-testid={`button-download-${report.id}`}
                      >
                        <a href={report.fileUrl} download>
                          <Download className="w-4 h-4 mr-2" />
                          Download
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted-foreground">
              No reports generated yet
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
