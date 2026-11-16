import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/auth-context';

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
  elasticsearchUrl: '',
  elasticsearchIndex: '',
  wazuhUrl: '',
  wazuhUsername: '',
  wazuhConfigured: false,
  suricataLogPath: '/var/log/suricata/eve.json',
  suricataEnabled: false,
  aiProvider: '',
  aiConfigured: false,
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
  const { token } = useAuth();

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Password/API-key fields intentionally stay empty.
  // The backend never returns these secrets.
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
      } catch (error) {
        setMessage({
          type: 'error',
          text: error instanceof Error ? error.message : 'Failed to load settings',
        });
      } finally {
        setLoading(false);
      }
    };

    loadSettings();
  }, [token]);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });

    window.setTimeout(() => {
      setMessage(null);
    }, 3500);
  };

  const save = async (
    section: string,
    url: string,
    body: Record<string, unknown>,
    onSuccess?: () => void,
  ) => {
    if (!token) {
      showMessage('error', 'You are not authenticated');
      return;
    }

    setSaving(section);

    try {
      await apiRequest(token, url, {
        method: 'PUT',
        body: JSON.stringify(body),
      });

      onSuccess?.();
      showMessage('success', `${section} settings saved`);
    } catch (error) {
      showMessage(
        'error',
        error instanceof Error ? error.message : `Failed to save ${section} settings`,
      );
    } finally {
      setSaving(null);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Configure Smart SOC integrations and preferences
        </p>
      </div>

      {message && (
        <div
          className={`rounded-md border px-4 py-3 text-sm ${
            message.type === 'success'
              ? 'border-green-500/30 bg-green-500/10 text-green-600'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          }`}
        >
          {message.text}
        </div>
      )}

      {loading ? (
        <Card className="border-card-border bg-card">
          <CardContent className="py-8 text-center text-muted-foreground">
            Loading settings...
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Elasticsearch */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Elasticsearch</CardTitle>
              <CardDescription>Configure Elasticsearch connection</CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="es-url">Elasticsearch URL</Label>
                <Input
                  id="es-url"
                  value={settings.elasticsearchUrl}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      elasticsearchUrl: e.target.value,
                    }))
                  }
                  placeholder="http://localhost:9200"
                  data-testid="input-es-url"
                />
              </div>

              <div>
                <Label htmlFor="es-index">Index Pattern</Label>
                <Input
                  id="es-index"
                  value={settings.elasticsearchIndex}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      elasticsearchIndex: e.target.value,
                    }))
                  }
                  placeholder="suricata-*"
                  data-testid="input-es-index"
                />
              </div>

              <Button
                disabled={saving === 'Elasticsearch'}
                onClick={() =>
                  save('Elasticsearch', '/api/settings/elasticsearch', {
                    url: settings.elasticsearchUrl,
                    indexPattern: settings.elasticsearchIndex,
                  })
                }
                data-testid="button-save-elasticsearch"
              >
                {saving === 'Elasticsearch' ? 'Saving...' : 'Save Elasticsearch Settings'}
              </Button>
            </CardContent>
          </Card>

          {/* Wazuh */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Wazuh</CardTitle>
              <CardDescription>Configure Wazuh SIEM integration</CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="wazuh-url">Wazuh API URL</Label>
                <Input
                  id="wazuh-url"
                  value={settings.wazuhUrl}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      wazuhUrl: e.target.value,
                    }))
                  }
                  placeholder="https://192.168.56.107:55000"
                  data-testid="input-wazuh-url"
                />
              </div>

              <div>
                <Label htmlFor="wazuh-user">Username</Label>
                <Input
                  id="wazuh-user"
                  value={settings.wazuhUsername}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      wazuhUsername: e.target.value,
                    }))
                  }
                  placeholder="wazuh"
                  data-testid="input-wazuh-user"
                />
              </div>

              <div>
                <Label htmlFor="wazuh-pass">Password</Label>
                <Input
                  id="wazuh-pass"
                  type="password"
                  value={wazuhPassword}
                  onChange={(e) => setWazuhPassword(e.target.value)}
                  placeholder={
                    settings.wazuhConfigured ? '••••••••  (saved)' : 'Enter Wazuh password'
                  }
                  data-testid="input-wazuh-pass"
                />
                {settings.wazuhConfigured && (
                  <p className="text-xs text-muted-foreground mt-1">
                    A password is already configured. Leave this blank to keep it unchanged.
                  </p>
                )}
              </div>

              <Button
                disabled={saving === 'Wazuh'}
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
                data-testid="button-save-wazuh"
              >
                {saving === 'Wazuh' ? 'Saving...' : 'Save Wazuh Settings'}
              </Button>
            </CardContent>
          </Card>

          {/* Suricata */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Suricata</CardTitle>
              <CardDescription>Configure Suricata IDS integration</CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="suricata-log-path">Log File Path</Label>
                <Input
                  id="suricata-log-path"
                  value={settings.suricataLogPath}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      suricataLogPath: e.target.value,
                    }))
                  }
                  placeholder="/var/log/suricata/eve.json"
                  data-testid="input-suricata-path"
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="suricata-enabled">Enable Suricata Integration</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Process Suricata alerts in real-time
                  </p>
                </div>

                <Switch
                  id="suricata-enabled"
                  checked={settings.suricataEnabled}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      suricataEnabled: checked,
                    }))
                  }
                  data-testid="switch-suricata-enabled"
                />
              </div>

              <Button
                disabled={saving === 'Suricata'}
                onClick={() =>
                  save('Suricata', '/api/settings/suricata', {
                    logPath: settings.suricataLogPath,
                    enabled: settings.suricataEnabled,
                  })
                }
                data-testid="button-save-suricata"
              >
                {saving === 'Suricata' ? 'Saving...' : 'Save Suricata Settings'}
              </Button>
            </CardContent>
          </Card>

          {/* AI */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">AI Provider</CardTitle>
              <CardDescription>Configure AI assistant settings</CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="ai-provider">Provider</Label>
                <Input
                  id="ai-provider"
                  value={settings.aiProvider}
                  onChange={(e) =>
                    setSettings((current) => ({
                      ...current,
                      aiProvider: e.target.value,
                    }))
                  }
                  placeholder="gemini"
                  data-testid="input-ai-provider"
                />
              </div>

              <div>
                <Label htmlFor="ai-key">API Key</Label>
                <Input
                  id="ai-key"
                  type="password"
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                  placeholder={settings.aiConfigured ? '••••••••  (saved)' : 'Enter API key'}
                  data-testid="input-ai-key"
                />

                {settings.aiConfigured && (
                  <p className="text-xs text-muted-foreground mt-1">
                    An API key is already configured. Leave this blank to keep it unchanged.
                  </p>
                )}
              </div>

              <Button
                disabled={saving === 'AI'}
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
                data-testid="button-save-ai"
              >
                {saving === 'AI' ? 'Saving...' : 'Save AI Settings'}
              </Button>
            </CardContent>
          </Card>

          {/* Notifications */}
          <Card className="border-card-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">Notifications</CardTitle>
              <CardDescription>Configure alert notification preferences</CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="notif-email">Email Notifications</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Receive email alerts for critical events
                  </p>
                </div>

                <Switch
                  id="notif-email"
                  checked={settings.emailNotifications}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      emailNotifications: checked,
                    }))
                  }
                  data-testid="switch-email-notif"
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="notif-slack">Slack Notifications</Label>
                  <p className="text-xs text-muted-foreground mt-1">
                    Send alerts to Slack channel
                  </p>
                </div>

                <Switch
                  id="notif-slack"
                  checked={settings.slackNotifications}
                  onCheckedChange={(checked) =>
                    setSettings((current) => ({
                      ...current,
                      slackNotifications: checked,
                    }))
                  }
                  data-testid="switch-slack-notif"
                />
              </div>

              <Button
                disabled={saving === 'Notifications'}
                onClick={() =>
                  save('Notifications', '/api/settings/notifications', {
                    email: settings.emailNotifications,
                    slack: settings.slackNotifications,
                  })
                }
                data-testid="button-save-notifications"
              >
                {saving === 'Notifications' ? 'Saving...' : 'Save Notification Settings'}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </motion.div>
  );
}