import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Cpu,
  Search,
  Plus,
  RefreshCw,
  Fingerprint,
  Activity,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Radio,
  Server,
  Zap,
  Sliders,
  ShieldCheck,
  ChevronRight,
  Info,
  Thermometer,
  Droplets,
  Gauge,
  BarChart3,
  Trash2,
  Pencil,
  ShieldAlert,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { useAuth } from '@/contexts/auth-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { toast } from 'sonner';

interface IotDevice {
  id: number;
  deviceId: string;
  name: string;
  deviceType: string;
  manufacturer: string;
  model: string;
  serialNumber: string | null;
  connectionStatus: 'online' | 'offline' | 'error';
  healthStatus: 'healthy' | 'degraded' | 'unknown';
  capabilities: string[];
  metadata: Record<string, any> | null;
  lastSeen: string | null;
  createdAt: string;
  updatedAt: string;
}

interface IotDeviceEvent {
  id: number;
  deviceId: number;
  eventType: string;
  status: 'info' | 'success' | 'warning' | 'error';
  sanitizedMessage: string;
  metadata: Record<string, any> | null;
  timestamp: string;
}

interface IotTelemetry {
  id: number;
  deviceId: number;
  metricName: string;
  metricValue: number;
  recordedAt: string;
}

const LOCAL_BRIDGE_URL = 'http://127.0.0.1:8088';

export default function IotDevicesPage() {
  const { user, token } = useAuth();
  const isAdmin = user?.role === 'admin';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline' | 'error'>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [bridgeConnected, setBridgeConnected] = useState<boolean | null>(null);

  // Admin device management state
  const [deviceToDelete, setDeviceToDelete] = useState<IotDevice | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deviceToEdit, setDeviceToEdit] = useState<IotDevice | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editManufacturer, setEditManufacturer] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editCapabilities, setEditCapabilities] = useState('');

  // New device form state
  const [newDeviceId, setNewDeviceId] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('fingerprint_scanner');
  const [newManufacturer, setNewManufacturer] = useState('Mantra');
  const [newModel, setNewModel] = useState('MFS100');
  const [newCapabilities, setNewCapabilities] = useState('fingerprint_capture, quality_score, nfiq_score');

  // Check local bridge connectivity periodically
  useEffect(() => {
    let isMounted = true;
    const checkBridge = async () => {
      try {
        const res = await fetch(`${LOCAL_BRIDGE_URL}/health`, { signal: AbortSignal.timeout(2000) });
        if (res.ok && isMounted) setBridgeConnected(true);
        else if (isMounted) setBridgeConnected(false);
      } catch {
        if (isMounted) setBridgeConnected(false);
      }
    };
    checkBridge();
    const interval = setInterval(checkBridge, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Fetch registered devices from SmartSOC API
  const { data: devicesData, isLoading, refetch } = useQuery({
    queryKey: ['iot-devices'],
    queryFn: async () => {
      const res = await fetch('/api/iot/devices', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load IoT devices');
      return (await res.json()) as {
        devices: IotDevice[];
        summary: { total: number; online: number; offline: number; error: number };
      };
    },
    refetchInterval: 5000,
  });

  // Fetch details for selected device
  const { data: selectedDeviceData, refetch: refetchSelected } = useQuery({
    queryKey: ['iot-device-detail', selectedDeviceId],
    queryFn: async () => {
      if (!selectedDeviceId) return null;
      const res = await fetch(`/api/iot/devices/${selectedDeviceId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to load device details');
      return (await res.json()) as {
        device: IotDevice;
        recentEvents: IotDeviceEvent[];
        recentTelemetry: IotTelemetry[];
      };
    },
    enabled: selectedDeviceId !== null,
    refetchInterval: 4000,
  });

  // Register device mutation
  const registerMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch('/api/iot/devices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          deviceId: newDeviceId.trim(),
          name: newName.trim(),
          deviceType: newType,
          manufacturer: newManufacturer.trim(),
          model: newModel.trim(),
          capabilities: newCapabilities.split(',').map((c) => c.trim()).filter(Boolean),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to register device');
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.isNew ? 'Device registered successfully' : 'Device configuration updated');
      queryClient.invalidateQueries({ queryKey: ['iot-devices'] });
      setIsRegisterOpen(false);
      setNewDeviceId('');
      setNewName('');
    },
    onError: (err: any) => {
      toast.error(err.message);
    },
  });

  // Delete device mutation (Admin only)
  const deleteMutation = useMutation({
    mutationFn: async (deviceId: number) => {
      const res = await fetch(`/api/iot/devices/${deviceId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to delete device');
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Device deleted successfully');
      queryClient.invalidateQueries({ queryKey: ['iot-devices'] });
      if (selectedDeviceId === deviceToDelete?.id) {
        setSelectedDeviceId(null);
      }
      setIsDeleteDialogOpen(false);
      setDeviceToDelete(null);
    },
    onError: (err: any) => {
      toast.error(err.message);
    },
  });

  // Edit device mutation (Admin only)
  const editMutation = useMutation({
    mutationFn: async () => {
      if (!deviceToEdit) return;
      const res = await fetch(`/api/iot/devices/${deviceToEdit.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editName.trim(),
          manufacturer: editManufacturer.trim(),
          model: editModel.trim(),
          capabilities: editCapabilities.split(',').map((c) => c.trim()).filter(Boolean),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update device configuration');
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Device configuration updated');
      queryClient.invalidateQueries({ queryKey: ['iot-devices'] });
      refetchSelected();
      setIsEditDialogOpen(false);
      setDeviceToEdit(null);
    },
    onError: (err: any) => {
      toast.error(err.message);
    },
  });

  const handleOpenEdit = (device: IotDevice, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDeviceToEdit(device);
    setEditName(device.name);
    setEditManufacturer(device.manufacturer);
    setEditModel(device.model);
    setEditCapabilities(device.capabilities?.join(', ') || '');
    setIsEditDialogOpen(true);
  };

  const handleOpenDelete = (device: IotDevice, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setDeviceToDelete(device);
    setIsDeleteDialogOpen(true);
  };

  // Trigger fingerprint capture via local bridge
  const handleTriggerCapture = async (device: IotDevice) => {
    setIsCapturing(true);
    toast.info('Starting scanner... Place your finger on the Mantra MFS100.', { duration: 4000 });
    try {
      const res = await fetch(`${LOCAL_BRIDGE_URL}/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId: device.id, timeout: 10000 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Finger captured! Quality: ${data.quality}% | NFIQ: ${data.nfiq}`, {
          description: 'Sanitized metadata recorded. Biometrics were discarded.',
        });
      } else {
        toast.error(`Capture failed: ${data.error || data.message || 'Sensor timeout'}`);
      }
    } catch {
      toast.error('Local device bridge unreachable. Ensure the Mantra agent is running on port 8088.');
    } finally {
      setIsCapturing(false);
      refetchSelected();
      refetch();
    }
  };

  // Preset selector helper
  const handlePresetChange = (preset: string) => {
    if (preset === 'mfs100') {
      setNewDeviceId('MANTRA-MFS100-PRIMARY');
      setNewName('Mantra MFS100 Fingerprint Scanner');
      setNewType('fingerprint_scanner');
      setNewManufacturer('Mantra');
      setNewModel('MFS100');
      setNewCapabilities('fingerprint_capture, quality_score, nfiq_score');
    } else if (preset === 'esp32') {
      setNewDeviceId('ESP32-ENV-SENSOR-01');
      setNewName('Server Room Climate Monitor');
      setNewType('environmental_sensor');
      setNewManufacturer('Espressif');
      setNewModel('ESP32-WROOM-32');
      setNewCapabilities('temperature, humidity, atmospheric_pressure');
    } else if (preset === 'rfid') {
      setNewDeviceId('RFID-ACCESS-DOOR-01');
      setNewName('Main Entry Door RFID Reader');
      setNewType('rfid_reader');
      setNewManufacturer('Generic');
      setNewModel('RC522');
      setNewCapabilities('rfid_uid_scan, badge_verification');
    }
  };

  const devices = devicesData?.devices || [];
  const summary = devicesData?.summary || { total: 0, online: 0, offline: 0, error: 0 };

  const filteredDevices = devices.filter((device) => {
    const matchesSearch =
      device.name.toLowerCase().includes(search.toLowerCase()) ||
      device.deviceId.toLowerCase().includes(search.toLowerCase()) ||
      device.model.toLowerCase().includes(search.toLowerCase()) ||
      device.manufacturer.toLowerCase().includes(search.toLowerCase()) ||
      (device.serialNumber && device.serialNumber.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || device.connectionStatus === statusFilter;
    const matchesType = typeFilter === 'all' || device.deviceType === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  const selectedDevice = selectedDeviceData?.device || devices.find((d) => d.id === selectedDeviceId);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">IoT Devices</h1>
            {bridgeConnected !== null && (
              <Badge
                variant="outline"
                className={`text-xs px-2.5 py-0.5 flex items-center gap-1.5 ${bridgeConnected
                    ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                    : 'border-amber-500/40 text-amber-400 bg-amber-500/10'
                  }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${bridgeConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
                {bridgeConnected ? 'Local Bridge Active' : 'Local Bridge Offline'}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground mt-1">
            Centralized telemetry, health monitoring, and edge-device management
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="border-card-border"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => setIsRegisterOpen(true)}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="w-4 h-4 mr-2" />
            Register Device
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-card-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Devices</CardTitle>
            <Cpu className="w-4 h-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.total}</div>
            <p className="text-xs text-muted-foreground mt-1">Registered hardware units</p>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Online Devices</CardTitle>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-400">{summary.online}</div>
            <p className="text-xs text-muted-foreground mt-1">Actively communicating</p>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Offline Devices</CardTitle>
            <XCircle className="w-4 h-4 text-zinc-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-zinc-400">{summary.offline}</div>
            <p className="text-xs text-muted-foreground mt-1">Unreachable or disconnected</p>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Device Errors</CardTitle>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-400">{summary.error}</div>
            <p className="text-xs text-muted-foreground mt-1">Requiring operator attention</p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <Card className="border-card-border bg-card">
        <CardHeader className="p-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search by name, model, manufacturer, serial..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="w-full md:w-36">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="online">Online</SelectItem>
                <SelectItem value="offline">Offline</SelectItem>
                <SelectItem value="error">Error</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-full md:w-44">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="fingerprint_scanner">Fingerprint Scanner</SelectItem>
                <SelectItem value="environmental_sensor">Sensor</SelectItem>
                <SelectItem value="rfid_reader">RFID Reader</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        {/* Device Table */}
        <CardContent className="p-0">
          {isLoading ? (
            <div className="text-center py-16 text-muted-foreground">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 opacity-50" />
              Loading IoT devices...
            </div>
          ) : filteredDevices.length === 0 ? (
            <div className="text-center py-16 px-4">
              <Cpu className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-foreground">No IoT devices found</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                {search || statusFilter !== 'all' || typeFilter !== 'all'
                  ? 'No devices match your current filters. Try resetting your search parameters.'
                  : 'Register your first device or connect the Mantra MFS100 local agent to begin monitoring.'}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsRegisterOpen(true)}
                className="mt-4"
              >
                <Plus className="w-4 h-4 mr-2" />
                Register Mantra MFS100
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Device</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Type</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Model / Make</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Serial No.</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Status</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Health</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground">Last Seen</th>
                    <th className="py-3 px-4 font-semibold text-muted-foreground text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDevices.map((device) => {
                    const isOnline = device.connectionStatus === 'online';
                    const isError = device.connectionStatus === 'error';
                    return (
                      <tr
                        key={device.id}
                        onClick={() => setSelectedDeviceId(device.id)}
                        className={`border-b border-border/50 hover:bg-muted/40 cursor-pointer transition-colors ${selectedDeviceId === device.id ? 'bg-muted/60' : ''
                          }`}
                      >
                        <td className="py-3 px-4 font-medium">
                          <div className="flex items-center gap-2.5">
                            {device.deviceType === 'fingerprint_scanner' ? (
                              <Fingerprint className="w-4 h-4 text-primary shrink-0" />
                            ) : device.deviceType === 'rfid_reader' ? (
                              <Radio className="w-4 h-4 text-primary shrink-0" />
                            ) : (
                              <Cpu className="w-4 h-4 text-primary shrink-0" />
                            )}
                            <div>
                              <div>{device.name}</div>
                              <div className="text-xs font-mono text-muted-foreground">{device.deviceId}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="outline" className="text-xs capitalize font-normal border-card-border">
                            {device.deviceType.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground">
                          {device.manufacturer} {device.model}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                          {device.serialNumber || '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${isOnline
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : isError
                                  ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                                  : 'bg-muted text-muted-foreground border border-border'
                              }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-400' : isError ? 'bg-red-400' : 'bg-zinc-500'
                                }`}
                            />
                            {device.connectionStatus.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 px-4 capitalize text-xs">
                          <span
                            className={
                              device.healthStatus === 'healthy'
                                ? 'text-emerald-400 font-medium'
                                : device.healthStatus === 'degraded'
                                  ? 'text-amber-400 font-medium'
                                  : 'text-muted-foreground'
                            }
                          >
                            {device.healthStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          {device.lastSeen ? format(new Date(device.lastSeen), 'MMM dd, HH:mm:ss') : 'Never'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 text-xs hover:bg-sidebar-accent"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDeviceId(device.id);
                              }}
                            >
                              View
                              <ChevronRight className="w-3.5 h-3.5 ml-1" />
                            </Button>
                            {isAdmin && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground hover:bg-muted"
                                  title="Edit Device Configuration"
                                  onClick={(e) => handleOpenEdit(device, e)}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                                  title="Delete Device (Admin Only)"
                                  onClick={(e) => handleOpenDelete(device, e)}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Selected Device Details Drawer */}
      <Sheet open={selectedDeviceId !== null} onOpenChange={(open) => !open && setSelectedDeviceId(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto bg-card border-card-border p-6">
          {selectedDevice && (
            <div className="space-y-6">
              <SheetHeader className="text-left space-y-2">
                <div className="flex items-center justify-between">
                  <Badge variant="outline" className="capitalize text-xs">
                    {selectedDevice.deviceType.replace(/_/g, ' ')}
                  </Badge>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${selectedDevice.connectionStatus === 'online'
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : selectedDevice.connectionStatus === 'error'
                          ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                          : 'bg-muted text-muted-foreground border border-border'
                      }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${selectedDevice.connectionStatus === 'online'
                          ? 'bg-emerald-400'
                          : selectedDevice.connectionStatus === 'error'
                            ? 'bg-red-400'
                            : 'bg-zinc-500'
                        }`}
                    />
                    {selectedDevice.connectionStatus.toUpperCase()}
                  </span>
                </div>
                <SheetTitle className="text-2xl font-bold">{selectedDevice.name}</SheetTitle>
                <SheetDescription className="font-mono text-xs text-muted-foreground">
                  ID: {selectedDevice.deviceId}
                </SheetDescription>
                {isAdmin && (
                  <div className="flex items-center gap-2 pt-2 border-t border-card-border/60">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs flex-1 hover:bg-muted"
                      onClick={() => handleOpenEdit(selectedDevice)}
                    >
                      <Pencil className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                      Edit Configuration
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 border-red-500/20"
                      onClick={() => handleOpenDelete(selectedDevice)}
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                      Delete Device
                    </Button>
                  </div>
                )}
              </SheetHeader>

              {/* Hardware Specifications Card */}
              <Card className="border-card-border bg-muted/20">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Hardware Specifications
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-1 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-xs text-muted-foreground block">Manufacturer</span>
                    <span className="font-medium">{selectedDevice.manufacturer}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Model</span>
                    <span className="font-medium">{selectedDevice.model}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Serial Number</span>
                    <span className="font-mono text-xs">{selectedDevice.serialNumber || 'Not reported yet'}</span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground block">Last Communication</span>
                    <span className="text-xs">
                      {selectedDevice.lastSeen ? format(new Date(selectedDevice.lastSeen), 'PPpp') : 'Never'}
                    </span>
                  </div>
                  {selectedDevice.capabilities && selectedDevice.capabilities.length > 0 && (
                    <div className="col-span-2 mt-1">
                      <span className="text-xs text-muted-foreground block mb-1">Capabilities</span>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedDevice.capabilities.map((cap) => (
                          <Badge key={cap} variant="secondary" className="text-xs font-normal">
                            {cap.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Action / Diagnostics Section (Mantra Scanner) */}
              {selectedDevice.deviceType === 'fingerprint_scanner' && (
                <Card className="border-card-border bg-card">
                  <CardHeader className="p-4 pb-2">
                    <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                      <span>Device Operations & Testing</span>
                      <ShieldCheck className="w-4 h-4 text-primary" />
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Strict biometric privacy enabled: raw scans are never transmitted or stored.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-4 pt-2">
                    <div className="flex flex-col sm:flex-row items-center gap-3">
                      <Button
                        onClick={() => handleTriggerCapture(selectedDevice)}
                        disabled={isCapturing}
                        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      >
                        <Fingerprint className={`w-4 h-4 mr-2 ${isCapturing ? 'animate-pulse' : ''}`} />
                        {isCapturing ? 'Scanning... Place Finger' : 'Trigger Fingerprint Capture'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Telemetry processing for scorecard */}
              {(() => {
                const telemetry = selectedDeviceData?.recentTelemetry || [];
                const qualityItems = telemetry.filter((t) => t.metricName === 'quality');
                const nfiqItems = telemetry.filter((t) => t.metricName === 'nfiq');
                const latestQuality = qualityItems.length > 0 ? qualityItems[0].metricValue : null;
                const latestNfiq = nfiqItems.length > 0 ? nfiqItems[0].metricValue : null;

                const latestCaptureEvent = selectedDeviceData?.recentEvents?.find(
                  (e) => e.eventType === 'capture_success' || e.eventType === 'capture_failed'
                );
                const latestDurationMs = latestCaptureEvent?.metadata?.durationMs || null;
                const qualityHistory = qualityItems.slice(0, 8).reverse();

                const tempItem = telemetry.find((t) => t.metricName === 'temperature');
                const humidityItem = telemetry.find((t) => t.metricName === 'humidity');
                const pressureItem = telemetry.find((t) => t.metricName === 'pressure');

                return (
                  <>
                    {/* Live Telemetry & Quality Scorecard (Fingerprint Scanner) */}
                    {selectedDevice.deviceType === 'fingerprint_scanner' && latestQuality !== null && (
                      <Card className="border-card-border bg-card">
                        <CardHeader className="p-4 pb-2">
                          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Activity className="w-3.5 h-3.5 text-primary" />
                              Live Biometric Quality & Telemetry
                            </span>
                            <Badge variant="outline" className="text-[10px] font-mono font-normal">
                              NIST NFIQ Standard
                            </Badge>
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Hardware quality scores and sensor diagnostics from the latest optical scan.
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="p-4 pt-2 space-y-4">
                          {/* Metrics Row */}
                          <div className="grid grid-cols-3 gap-2.5">
                            {/* Quality Score */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 flex flex-col justify-between">
                              <span className="text-[11px] text-muted-foreground block font-medium">Scan Quality</span>
                              <div className="my-1">
                                <span
                                  className={`text-2xl font-bold font-mono ${
                                    latestQuality >= 75
                                      ? 'text-emerald-400'
                                      : latestQuality >= 60
                                        ? 'text-teal-400'
                                        : latestQuality >= 40
                                          ? 'text-amber-400'
                                          : 'text-rose-400'
                                  }`}
                                >
                                  {latestQuality}%
                                </span>
                              </div>
                              <span className="text-[10px] text-muted-foreground">
                                {latestQuality >= 75
                                  ? 'Optimal Ridges'
                                  : latestQuality >= 60
                                    ? 'Acceptable'
                                    : latestQuality >= 40
                                      ? 'Marginal'
                                      : 'Low Quality'}
                              </span>
                            </div>

                            {/* NFIQ Rating */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 flex flex-col justify-between">
                              <span className="text-[11px] text-muted-foreground block font-medium">NIST NFIQ</span>
                              <div className="my-1">
                                <span
                                  className={`text-2xl font-bold font-mono ${
                                    latestNfiq === 1
                                      ? 'text-emerald-400'
                                      : latestNfiq === 2
                                        ? 'text-teal-400'
                                        : latestNfiq === 3
                                          ? 'text-sky-400'
                                          : latestNfiq === 4
                                            ? 'text-amber-400'
                                            : 'text-rose-400'
                                  }`}
                                >
                                  {latestNfiq !== null ? `Grade ${latestNfiq}` : '--'}
                                </span>
                              </div>
                              <span className="text-[10px] text-muted-foreground">
                                {latestNfiq === 1
                                  ? 'Grade 1 (Best)'
                                  : latestNfiq === 2
                                    ? 'Grade 2 (High)'
                                    : latestNfiq === 3
                                      ? 'Grade 3 (Fair)'
                                      : 'Grade 4-5 (Poor)'}
                              </span>
                            </div>

                            {/* Capture Latency */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 flex flex-col justify-between">
                              <span className="text-[11px] text-muted-foreground block font-medium">Capture Speed</span>
                              <div className="my-1">
                                <span className="text-2xl font-bold font-mono text-foreground">
                                  {latestDurationMs ? `${latestDurationMs}ms` : '--'}
                                </span>
                              </div>
                              <span className="text-[10px] text-muted-foreground">USB IO Latency</span>
                            </div>
                          </div>

                          {/* Quality Meter Bar */}
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs">
                              <span className="text-muted-foreground">Optical Fidelity Gauge</span>
                              <span className="font-mono text-xs font-semibold">{latestQuality}%</span>
                            </div>
                            <div className="h-2 w-full bg-muted/40 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all duration-500 rounded-full ${
                                  latestQuality >= 75
                                    ? 'bg-emerald-500'
                                    : latestQuality >= 60
                                      ? 'bg-teal-500'
                                      : latestQuality >= 40
                                        ? 'bg-amber-500'
                                        : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(Math.max(latestQuality, 0), 100)}%` }}
                              />
                            </div>
                          </div>

                          {/* Historical Scan Quality Mini-bars */}
                          {qualityHistory.length > 1 && (
                            <div className="pt-1">
                              <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                                <span className="flex items-center gap-1">
                                  <BarChart3 className="w-3 h-3 text-muted-foreground" />
                                  Recent Scans Fidelity Trend
                                </span>
                                <span className="text-[10px] font-mono">{qualityHistory.length} recorded scans</span>
                              </div>
                              <div className="flex items-end gap-1.5 h-14 p-2 rounded-lg bg-muted/20 border border-card-border">
                                {qualityHistory.map((item, idx) => (
                                  <div key={item.id || idx} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                    <div
                                      className={`w-full rounded-sm transition-all duration-300 ${
                                        item.metricValue >= 75
                                          ? 'bg-emerald-400'
                                          : item.metricValue >= 60
                                            ? 'bg-teal-400'
                                            : item.metricValue >= 40
                                              ? 'bg-amber-400'
                                              : 'bg-rose-400'
                                      }`}
                                      style={{ height: `${Math.max(item.metricValue * 0.75, 10)}%` }}
                                      title={`Scan ${idx + 1}: ${item.metricValue}% Quality`}
                                    />
                                    <span className="text-[8px] font-mono text-muted-foreground">{item.metricValue}%</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    )}

                    {/* Live Telemetry Scorecard (Environmental Climate Sensor) */}
                    {selectedDevice.deviceType === 'environmental_sensor' && (
                      <Card className="border-card-border bg-card">
                        <CardHeader className="p-4 pb-2">
                          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Activity className="w-3.5 h-3.5 text-primary" />
                              Server Room Climate Telemetry
                            </span>
                            <Badge variant="outline" className="text-[10px] font-mono font-normal">
                              BME280 Real-time
                            </Badge>
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Live environmental telemetry streaming from ESP32 hardware telemetry daemon.
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="p-4 pt-2 space-y-3">
                          <div className="grid grid-cols-3 gap-2.5">
                            {/* Temperature */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 text-center">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground text-xs mb-1">
                                <Thermometer className="w-3.5 h-3.5 text-orange-400" />
                                <span>Temp</span>
                              </div>
                              <div className="text-xl font-bold font-mono text-foreground">
                                {tempItem ? `${tempItem.metricValue.toFixed(1)}°C` : '--'}
                              </div>
                              <span className="text-[10px] text-emerald-400 font-medium">Optimal</span>
                            </div>

                            {/* Humidity */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 text-center">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground text-xs mb-1">
                                <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                                <span>Humidity</span>
                              </div>
                              <div className="text-xl font-bold font-mono text-foreground">
                                {humidityItem ? `${humidityItem.metricValue.toFixed(1)}%` : '--'}
                              </div>
                              <span className="text-[10px] text-emerald-400 font-medium">Nominal</span>
                            </div>

                            {/* Pressure */}
                            <div className="p-3 rounded-lg border border-card-border bg-muted/20 text-center">
                              <div className="flex items-center justify-center gap-1 text-muted-foreground text-xs mb-1">
                                <Gauge className="w-3.5 h-3.5 text-indigo-400" />
                                <span>Pressure</span>
                              </div>
                              <div className="text-xl font-bold font-mono text-foreground">
                                {pressureItem ? `${Math.round(pressureItem.metricValue)} hPa` : '--'}
                              </div>
                              <span className="text-[10px] text-muted-foreground">Standard</span>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}
                  </>
                );
              })()}

              {/* Recent Activity Events */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                  Recent Device Activity
                </h4>
                {selectedDeviceData?.recentEvents && selectedDeviceData.recentEvents.length > 0 ? (
                  <div className="space-y-2">
                    {selectedDeviceData.recentEvents.map((evt) => (
                      <div
                        key={evt.id}
                        className="p-3 rounded-lg border border-card-border bg-muted/20 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold capitalize text-foreground flex items-center gap-1.5">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${evt.status === 'success'
                                  ? 'bg-emerald-400'
                                  : evt.status === 'error'
                                    ? 'bg-red-400'
                                    : 'bg-primary'
                                }`}
                            />
                            {evt.eventType.replace(/_/g, ' ')}
                          </span>
                          <span className="text-muted-foreground text-[10px]">
                            {format(new Date(evt.timestamp), 'HH:mm:ss · dd MMM')}
                          </span>
                        </div>
                        <p className="text-muted-foreground">{evt.sanitizedMessage}</p>
                        {evt.metadata && Object.keys(evt.metadata).length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1 font-mono text-[10px] text-primary/80">
                            {Object.entries(evt.metadata).map(([k, v]) => (
                              <span key={k}>
                                {k}: {String(v)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-card-border rounded-lg">
                    No recent events recorded for this device.
                  </div>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Register Device Dialog */}
      <Dialog open={isRegisterOpen} onOpenChange={setIsRegisterOpen}>
        <DialogContent className="sm:max-w-md bg-card border-card-border">
          <DialogHeader>
            <DialogTitle>Register IoT Device</DialogTitle>
            <DialogDescription>
              Provision a new hardware device or load a pre-configured template.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs">Quick Template</Label>
              <Select onValueChange={handlePresetChange}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Choose a hardware template..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mfs100">Mantra MFS100 Fingerprint Scanner (USB)</SelectItem>
                  <SelectItem value="esp32">ESP32 Environmental Sensor (WiFi/MQTT)</SelectItem>
                  <SelectItem value="rfid">RC522 RFID Access Reader</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="deviceId" className="text-xs">Device Identifier (Unique)</Label>
              <Input
                id="deviceId"
                value={newDeviceId}
                onChange={(e) => setNewDeviceId(e.target.value)}
                placeholder="e.g. MANTRA-MFS100-01"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs">Display Name</Label>
              <Input
                id="name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Desk Scanner 1"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="manufacturer" className="text-xs">Manufacturer</Label>
                <Input
                  id="manufacturer"
                  value={newManufacturer}
                  onChange={(e) => setNewManufacturer(e.target.value)}
                  placeholder="e.g. Mantra"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="model" className="text-xs">Model</Label>
                <Input
                  id="model"
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  placeholder="e.g. MFS100"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="capabilities" className="text-xs">Capabilities (Comma-separated)</Label>
              <Input
                id="capabilities"
                value={newCapabilities}
                onChange={(e) => setNewCapabilities(e.target.value)}
                placeholder="capture, quality, nfiq"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsRegisterOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => registerMutation.mutate()}
              disabled={!newDeviceId.trim() || !newName.trim() || registerMutation.isPending}
              className="bg-primary text-primary-foreground"
            >
              {registerMutation.isPending ? 'Registering...' : 'Register Device'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Device Confirmation Dialog (Admin only) */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md bg-card border-card-border">
          <DialogHeader>
            <div className="flex items-center gap-2 text-red-400 mb-1">
              <ShieldAlert className="w-5 h-5" />
              <DialogTitle className="text-foreground">Delete IoT Device</DialogTitle>
            </div>
            <DialogDescription>
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-foreground">{deviceToDelete?.name}</span>{' '}
              ({deviceToDelete?.deviceId})?
              <span className="block mt-2 text-xs text-amber-400/90 bg-amber-500/10 p-2.5 rounded border border-amber-500/20">
                This action is irreversible. All historical telemetry points and audit logs associated with this device will be permanently purged from the database.
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0 mt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deviceToDelete && deleteMutation.mutate(deviceToDelete.id)}
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Device Dialog (Admin only) */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-md bg-card border-card-border">
          <DialogHeader>
            <DialogTitle>Edit IoT Device</DialogTitle>
            <DialogDescription>
              Modify device metadata, operational labels, and reported capabilities.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="editName" className="text-xs">Device Name</Label>
              <Input
                id="editName"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="e.g. Server Room Climate Monitor"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="editManufacturer" className="text-xs">Manufacturer</Label>
                <Input
                  id="editManufacturer"
                  value={editManufacturer}
                  onChange={(e) => setEditManufacturer(e.target.value)}
                  placeholder="e.g. Mantra"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="editModel" className="text-xs">Model</Label>
                <Input
                  id="editModel"
                  value={editModel}
                  onChange={(e) => setEditModel(e.target.value)}
                  placeholder="e.g. MFS100"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="editCapabilities" className="text-xs">
                Capabilities (comma-separated)
              </Label>
              <Input
                id="editCapabilities"
                value={editCapabilities}
                onChange={(e) => setEditCapabilities(e.target.value)}
                placeholder="e.g. fingerprint_capture, quality_score, nfiq_score"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditDialogOpen(false)}
              disabled={editMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={editMutation.isPending || !editName.trim()}
              onClick={() => editMutation.mutate()}
            >
              {editMutation.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

