import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, Router as WouterRouter, Redirect } from 'wouter';
import { AuthProvider } from '@/contexts/auth-context';
import { ProtectedRoute } from '@/components/protected-route';
import { AppShell } from '@/components/app-shell';
import LoginPage from '@/pages/login';
import RegisterPage from '@/pages/register';
import DashboardPage from '@/pages/dashboard';
import AlertsPage from '@/pages/alerts';
import AlertDetailPage from '@/pages/alert-detail';
import IncidentsPage from '@/pages/incidents';
import IncidentDetailPage from '@/pages/incident-detail';
import AssetsPage from '@/pages/assets';
import IotDevicesPage from '@/pages/iot-devices';
import ThreatIntelPage from '@/pages/threat-intel';
import AiAssistantPage from '@/pages/ai-assistant';
import ResponsePage from '@/pages/response';
import ReportsPage from '@/pages/reports';
import UsersPage from '@/pages/users';
import SettingsPage from '@/pages/settings';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <DashboardPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/dashboard">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <DashboardPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/alerts">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <AlertsPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/alerts/:id">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <AlertDetailPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/incidents">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <IncidentsPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/incidents/:id">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <IncidentDetailPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/assets">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <AssetsPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/iot-devices">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <IotDevicesPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/iot-logs">
        <Redirect to="/iot-devices" />
      </Route>
      <Route path="/threat-intel">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <ThreatIntelPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/ai-assistant">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <AiAssistantPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/response">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <ResponsePage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/reports">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <ReportsPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/users">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <UsersPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route path="/settings">
        {() => (
          <ProtectedRoute>
            <AppShell>
              <SettingsPage />
            </AppShell>
          </ProtectedRoute>
        )}
      </Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
          <Toaster
            position="top-right"
            toastOptions={{
              style: {
                background: 'hsl(222 47% 13%)',
                color: 'hsl(210 40% 98%)',
                border: '1px solid hsl(217 33% 20%)',
              },
            }}
          />
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
