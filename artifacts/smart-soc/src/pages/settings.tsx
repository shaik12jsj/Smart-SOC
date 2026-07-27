import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';

export default function SettingsPage() {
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

      <div className="space-y-6">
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
                placeholder="https://localhost:9200"
                data-testid="input-es-url"
              />
            </div>
            <div>
              <Label htmlFor="es-index">Index Pattern</Label>
              <Input id="es-index" placeholder="soc-*" data-testid="input-es-index" />
            </div>
            <Button data-testid="button-save-elasticsearch">Save Elasticsearch Settings</Button>
          </CardContent>
        </Card>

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
                placeholder="https://wazuh-server:55000"
                data-testid="input-wazuh-url"
              />
            </div>
            <div>
              <Label htmlFor="wazuh-user">Username</Label>
              <Input id="wazuh-user" placeholder="admin" data-testid="input-wazuh-user" />
            </div>
            <div>
              <Label htmlFor="wazuh-pass">Password</Label>
              <Input
                id="wazuh-pass"
                type="password"
                placeholder="••••••••"
                data-testid="input-wazuh-pass"
              />
            </div>
            <Button data-testid="button-save-wazuh">Save Wazuh Settings</Button>
          </CardContent>
        </Card>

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
              <Switch id="suricata-enabled" data-testid="switch-suricata-enabled" />
            </div>
            <Button data-testid="button-save-suricata">Save Suricata Settings</Button>
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">AI Provider</CardTitle>
            <CardDescription>Configure AI assistant settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="ai-provider">Provider</Label>
              <Input id="ai-provider" placeholder="OpenAI" data-testid="input-ai-provider" />
            </div>
            <div>
              <Label htmlFor="ai-key">API Key</Label>
              <Input
                id="ai-key"
                type="password"
                placeholder="sk-..."
                data-testid="input-ai-key"
              />
            </div>
            <Button data-testid="button-save-ai">Save AI Settings</Button>
          </CardContent>
        </Card>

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
              <Switch id="notif-email" defaultChecked data-testid="switch-email-notif" />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="notif-slack">Slack Notifications</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Send alerts to Slack channel
                </p>
              </div>
              <Switch id="notif-slack" data-testid="switch-slack-notif" />
            </div>
            <Button data-testid="button-save-notifications">Save Notification Settings</Button>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
