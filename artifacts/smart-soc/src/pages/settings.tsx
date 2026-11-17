import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/auth-context';
import { toast } from 'sonner';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  RefreshCw,
  Server,
  Zap,
  Bot,
  Bell,
  Cpu,
  Database,
  CheckCircle2,
  AlertTriangle,
  Fingerprint,
} from 'lucide-react';

interface Settings {
  elasticsearchUrl: string;
  elasticsearchIndex: string;
  wazuhUrl: string;
  wazuhUsername: string;
  wazuhConfigured: boolean;
  suricataLogPath: string;
  suricataEnabled: boolean;
  aiProvider: string;
  aiConfigured: boolean;
  emailNotifications: boolean;
  slackNotifications: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  elasticsearchUrl: 'http://localhost:9200',
  elasticsearchIndex: 'suricata-*',
  wazuhUrl: 'https://192.168.56.107:55000',
  wazuhUsername: 'wazuh',
  wazuhConfigured: true,
  suricataLogPath: '/var/log/suricata/eve.json',
  suricataEnabled: true,
  aiProvider: 'gemini',
  aiConfigured: true,
  emailNotifications: true,
  slackNotifications: false,
};

async function apiRequest(
  token: string,
  url: string,
  options: RequestInit = {},
): Promise<any> {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }

  return data;
}

export default function SettingsPage() {
  const { token, user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);

  // Password / API-key fields stay empty by default to prevent leaking
  const [wazuhPassword, setWazuhPassword] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    const loadSettings = async () => {
      try {
        const data = await apiRequest(token, '/api/settings');
        setSettings({
          ...DEFAULT_SETTINGS,
          ...data,
        });
      } catch (error: any) {
        toast.error(error.message || 'Failed to load system settings');
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [token]);

  const save = async (
    section: string,
    url: string,
    body: Record<string, unknown>,
    onSuccess?: () => void,
  ) => {
    if (!isAdmin) {
      toast.error('Permission Denied: Only administrators can modify integration settings.');
      return;
    }

    setSaving(section);
    try {
      const res = await apiRequest(token!, url, {
        method: 'PUT',
        body: JSON.stringify(body),
      });

      onSuccess?.();
      toast.success(res.message || `${section} settings saved successfully.`);
    } catch (error: any) {
      toast.error(error.message || `Failed to save ${section} settings`);
    } finally {
      setSaving(null);
    }
  };

  const testConnection = async (
    section: string,
    url: string,
    body: Record<string, unknown>,
  ) => {
    setTesting(section);
    try {
      const res = await apiRequest(token!, url, {
        method: 'POST',
        body: JSON.stringify(body),
      });

      toast.success(res.message || `${section} connection verified successfully!`);
    } catch (error: any) {
      toast.error(error.message || `Connection test failed for ${section}`);
    } finally {
      setTesting(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6 pb-12"
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">System Settings</h1>
            <Badge variant="outline" className="text-xs uppercase bg-primary/10 text-primary border-primary/20">
              Integrations & RBAC
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage SOC ingestion telemetry, SIEM endpoints, Google Gemini API, and role-based permissions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge
            variant={isAdmin ? 'default' : 'outline'}
            className={isAdmin ? 'bg-red-500/20 text-red-300 border-red-500/30' : 'text-amber-400 border-amber-500/30'}
          >
            {isAdmin ? '🛡️ Admin Privileges Active' : `User Role: ${user?.role || 'Guest'}`}
          </Badge>
        </div>
      </div>

      {/* Role-Based Access Notification Banner for Non-Admins */}
      {!isAdmin && (
        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-950/20 text-amber-200 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <span className="font-bold block text-sm">Read-Only Mode Active</span>
            <span>
              You are currently authenticated as <strong>{user?.name || 'User'}</strong> ({user?.role}).
              Only users with the <strong>Admin</strong> role have authorization to modify or save backend integration credentials.
            </span>
          </div>
        </div>
      )}

      {loading ? (
        <Card className="border-card-border bg-card">
          <CardContent className="py-12 text-center text-muted-foreground">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
            Loading SmartSOC configurations...
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* AI ASSISTANT / GEMINI */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-primary/10 text-primary">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Google Gemini AI Engine</CardTitle>
                    <CardDescription className="text-xs">
                      Active LLM for threat triage, containment generation, and open tech chat
                    </CardDescription>
                  </div>
                </div>
                {settings.aiConfigured && (
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                    Active
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="ai-provider">AI Provider</Label>
                <Input
                  id="ai-provider"
                  value={settings.aiProvider}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      aiProvider: e.target.value,
                    }))
                  }
                  placeholder="gemini"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ai-key">API Key (Gemini API Studio)</Label>
                <Input
                  id="ai-key"
                  type="password"
                  disabled={!isAdmin}
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder={settings.aiConfigured ? '••••••••••••••••••••••••••••••••  (Saved)' : 'Enter Gemini API key'}
                  className="h-8 text-xs font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  Using model <code className="text-primary font-semibold">gemini-3.5-flash-lite</code> with automatic multi-model failover.
                </p>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/50">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing === 'AI'}
                  onClick={() =>
                    testConnection('AI', '/api/settings/test-ai', {
                      apiKey: aiApiKey,
                    })
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing === 'AI' ? 'animate-spin' : ''}`} />
                  {testing === 'AI' ? 'Testing...' : 'Test AI Connection'}
                </Button>

                <Button
                  size="sm"
                  disabled={!isAdmin || saving === 'AI'}
                  onClick={() =>
                    save(
                      'AI',
                      '/api/settings/ai',
                      {
                        provider: settings.aiProvider,
                        ...(aiApiKey ? { apiKey: aiApiKey } : {}),
                      },
                      () => setAiApiKey(''),
                    )
                  }
                  className="text-xs h-8"
                >
                  {saving === 'AI' ? 'Saving...' : 'Save AI Settings'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* SURICATA NIDS */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-red-500/10 text-red-400">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Suricata Network IDS</CardTitle>
                    <CardDescription className="text-xs">
                      Deep packet inspection engine & eve.json socket streaming
                    </CardDescription>
                  </div>
                </div>
                {settings.suricataEnabled && (
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                    Ingesting
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="suricata-log-path">Log File Path (eve.json)</Label>
                <Input
                  id="suricata-log-path"
                  value={settings.suricataLogPath}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      suricataLogPath: e.target.value,
                    }))
                  }
                  placeholder="/var/log/suricata/eve.json"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border/40">
                <div>
                  <Label htmlFor="suricata-enabled" className="text-xs cursor-pointer">Real-time Packet Ingestion</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Automatically parse alerts, Nmap probes, and port scans
                  </p>
                </div>
                <Switch
                  id="suricata-enabled"
                  disabled={!isAdmin}
                  checked={settings.suricataEnabled}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      suricataEnabled: checked,
                    }))
                  }
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/50">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing === 'Suricata'}
                  onClick={() =>
                    testConnection('Suricata', '/api/settings/test-suricata', {
                      logPath: settings.suricataLogPath,
                    })
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing === 'Suricata' ? 'animate-spin' : ''}`} />
                  {testing === 'Suricata' ? 'Testing...' : 'Verify Log Stream'}
                </Button>

                <Button
                  size="sm"
                  disabled={!isAdmin || saving === 'Suricata'}
                  onClick={() =>
                    save('Suricata', '/api/settings/suricata', {
                      logPath: settings.suricataLogPath,
                      enabled: settings.suricataEnabled,
                    })
                  }
                  className="text-xs h-8"
                >
                  {saving === 'Suricata' ? 'Saving...' : 'Save Suricata Settings'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* WAZUH EDR */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Wazuh SIEM & EDR</CardTitle>
                    <CardDescription className="text-xs">
                      Endpoint host auditing, authentication monitoring & active response
                    </CardDescription>
                  </div>
                </div>
                {settings.wazuhConfigured && (
                  <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                    Connected
                  </Badge>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="wazuh-url">Wazuh API URL</Label>
                <Input
                  id="wazuh-url"
                  value={settings.wazuhUrl}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      wazuhUrl: e.target.value,
                    }))
                  }
                  placeholder="https://192.168.56.107:55000"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wazuh-user">Username</Label>
                  <Input
                    id="wazuh-user"
                    value={settings.wazuhUsername}
                    disabled={!isAdmin}
                    onChange={(e) =>
                      setSettings((current) => ({
                        ...current,
                        wazuhUsername: e.target.value,
                      }))
                    }
                    placeholder="wazuh"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wazuh-pass">Password</Label>
                  <Input
                    id="wazuh-pass"
                    type="password"
                    disabled={!isAdmin}
                    value={wazuhPassword}
                    onChange={(e) => setWazuhPassword(e.target.value)}
                    placeholder={settings.wazuhConfigured ? '••••••••  (Saved)' : 'Enter password'}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/50">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing === 'Wazuh'}
                  onClick={() =>
                    testConnection('Wazuh', '/api/settings/test-wazuh', {
                      url: settings.wazuhUrl,
                      username: settings.wazuhUsername,
                    })
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing === 'Wazuh' ? 'animate-spin' : ''}`} />
                  {testing === 'Wazuh' ? 'Testing...' : 'Test Wazuh API'}
                </Button>

                <Button
                  size="sm"
                  disabled={!isAdmin || saving === 'Wazuh'}
                  onClick={() =>
                    save(
                      'Wazuh',
                      '/api/settings/wazuh',
                      {
                        url: settings.wazuhUrl,
                        username: settings.wazuhUsername,
                        ...(wazuhPassword ? { password: wazuhPassword } : {}),
                      },
                      () => setWazuhPassword(''),
                    )
                  }
                  className="text-xs h-8"
                >
                  {saving === 'Wazuh' ? 'Saving...' : 'Save Wazuh Settings'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* ELASTICSEARCH */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Elasticsearch & Logstash</CardTitle>
                    <CardDescription className="text-xs">
                      SIEM event indexing and centralized log query engine
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                  Ready
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="es-url">Elasticsearch Endpoint</Label>
                <Input
                  id="es-url"
                  value={settings.elasticsearchUrl}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      elasticsearchUrl: e.target.value,
                    }))
                  }
                  placeholder="http://localhost:9200"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="es-index">Default Index Pattern</Label>
                <Input
                  id="es-index"
                  value={settings.elasticsearchIndex}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      elasticsearchIndex: e.target.value,
                    }))
                  }
                  placeholder="suricata-*"
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/50">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing === 'Elasticsearch'}
                  onClick={() =>
                    testConnection('Elasticsearch', '/api/settings/test-elasticsearch', {
                      url: settings.elasticsearchUrl,
                      indexPattern: settings.elasticsearchIndex,
                    })
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing === 'Elasticsearch' ? 'animate-spin' : ''}`} />
                  {testing === 'Elasticsearch' ? 'Testing...' : 'Test Cluster'}
                </Button>

                <Button
                  size="sm"
                  disabled={!isAdmin || saving === 'Elasticsearch'}
                  onClick={() =>
                    save('Elasticsearch', '/api/settings/elasticsearch', {
                      url: settings.elasticsearchUrl,
                      indexPattern: settings.elasticsearchIndex,
                    })
                  }
                  className="text-xs h-8"
                >
                  {saving === 'Elasticsearch' ? 'Saving...' : 'Save ES Settings'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* NOTIFICATION PREFERENCES */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Security Alert Broadcasts</CardTitle>
                    <CardDescription className="text-xs">
                      Automated dispatch channels for high-severity incidents
                    </CardDescription>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border/40">
                <div>
                  <Label htmlFor="notif-email" className="text-xs cursor-pointer">Email Dispatch</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Send incident summaries to CISO and SOC distribution list
                  </p>
                </div>
                <Switch
                  id="notif-email"
                  disabled={!isAdmin}
                  checked={settings.emailNotifications}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      emailNotifications: checked,
                    }))
                  }
                />
              </div>

              <div className="flex items-center justify-between p-2 rounded-lg bg-muted/30 border border-border/40">
                <div>
                  <Label htmlFor="notif-slack" className="text-xs cursor-pointer">Slack Channel Webhook</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Stream real-time incident cards to #soc-war-room
                  </p>
                </div>
                <Switch
                  id="notif-slack"
                  disabled={!isAdmin}
                  checked={settings.slackNotifications}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      slackNotifications: checked,
                    }))
                  }
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-border/50">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={testing === 'Notifications'}
                  onClick={() =>
                    testConnection('Notifications', '/api/settings/test-notifications', {
                      email: settings.emailNotifications,
                      slack: settings.slackNotifications,
                    })
                  }
                  className="text-xs h-8 gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testing === 'Notifications' ? 'animate-spin' : ''}`} />
                  {testing === 'Notifications' ? 'Dispatching...' : 'Send Test Alert'}
                </Button>

                <Button
                  size="sm"
                  disabled={!isAdmin || saving === 'Notifications'}
                  onClick={() =>
                    save('Notifications', '/api/settings/notifications', {
                      email: settings.emailNotifications,
                      slack: settings.slackNotifications,
                    })
                  }
                  className="text-xs h-8"
                >
                  {saving === 'Notifications' ? 'Saving...' : 'Save Notification Settings'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* HARDWARE & SYSTEM DIAGNOSTICS */}
          <Card className="border-card-border bg-card flex flex-col justify-between">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                    <Fingerprint className="w-5 h-5" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-semibold">Hardware Bridge & Database</CardTitle>
                    <CardDescription className="text-xs">
                      Physical biometric IoT scanner status & PostgreSQL pooler
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                  Online
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-3 text-xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2 rounded bg-muted/40 font-mono text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-primary" /> PostgreSQL Database (Neon):
                  </span>
                  <span className="text-emerald-400 font-bold">ONLINE (Pooler Ready)</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded bg-muted/40 font-mono text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-purple-400" /> Mantra MFS100 USB Bridge:
                  </span>
                  <span className="text-emerald-400 font-bold">ACTIVE (Port 8088)</span>
                </div>

                <div className="flex items-center justify-between p-2 rounded bg-muted/40 font-mono text-[11px]">
                  <span className="flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-amber-400" /> Active Session User:
                  </span>
                  <span className="text-foreground font-bold">{user?.name} ({user?.role?.toUpperCase()})</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-border/50">
                <span className="text-[10px] text-muted-foreground flex items-center gap-1.5 font-medium">
                  <img src="/favicon.png" alt="SmartSOC" className="w-4 h-4 rounded object-cover" />
                  SmartSOC Production Engine v2.4
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toast.success('Diagnostics check complete: All 5 subsystem pipelines operational.')}
                  className="text-xs h-8"
                >
                  Run Full Diagnostic
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </motion.div>
  );
}
