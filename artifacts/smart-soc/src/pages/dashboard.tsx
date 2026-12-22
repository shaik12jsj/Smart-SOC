import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ShieldAlert,
  Server,
  TrendingUp,
  TrendingDown,
} from 'lucide-react';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

import {
  useGetDashboardStats,
  useGetEventsTimeline,
  useGetSeverityDistribution,
  useGetProtocolDistribution,
  useGetTopAttackers,
  useGetEvents,
  getGetDashboardStatsQueryKey,
  getGetEventsTimelineQueryKey,
  getGetSeverityDistributionQueryKey,
  getGetProtocolDistributionQueryKey,
  getGetTopAttackersQueryKey,
  getGetEventsQueryKey,
} from '@workspace/api-client-react';

import {
  Area,
  AreaChart,
  Pie,
  PieChart,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

import { SeverityBadge } from '@/components/severity-badge';
import { format } from 'date-fns';

export default function DashboardPage() {
  const {
    data: stats,
    isLoading: statsLoading,
    error: statsError,
  } =
    useGetDashboardStats({
      query: {
        queryKey: getGetDashboardStatsQueryKey(),
        refetchInterval: 15000,
      },
    });

  const { data: timeline, error: timelineError } = useGetEventsTimeline({
    query: {
      queryKey: getGetEventsTimelineQueryKey(),
      refetchInterval: 15000,
    },
  });

  const { data: severityDist, error: severityError } =
    useGetSeverityDistribution({
      query: {
        queryKey: getGetSeverityDistributionQueryKey(),
        refetchInterval: 15000,
      },
    });

  const { data: protocolDist, error: protocolError } =
    useGetProtocolDistribution({
      query: {
        queryKey: getGetProtocolDistributionQueryKey(),
        refetchInterval: 15000,
      },
    });

  const { data: topAttackers, error: attackersError } =
    useGetTopAttackers({
      query: {
        queryKey: getGetTopAttackersQueryKey(),
        refetchInterval: 15000,
      },
    });

  const { data: recentEvents, error: eventsError } = useGetEvents(
    { limit: 10 },
    {
      query: {
        queryKey: getGetEventsQueryKey({ limit: 10 }),
        refetchInterval: 15000,
      },
    },
  );

  const dashboardErrors = [
    { label: 'Statistics', error: statsError },
    { label: 'Event timeline', error: timelineError },
    { label: 'Severity distribution', error: severityError },
    { label: 'Protocol distribution', error: protocolError },
    { label: 'Top attackers', error: attackersError },
    { label: 'Recent events', error: eventsError },
  ].filter(({ error }) => error !== null);

  const statCards = [
    {
      title: 'Total Alerts',
      value: stats?.totalAlerts ?? '—',
      icon: Activity,
      color: 'text-blue-500',
    },
    {
      title: 'Critical',
      value: stats?.criticalAlerts ?? '—',
      icon: AlertTriangle,
      color: 'text-red-500',
    },
    {
      title: 'High',
      value: stats?.highAlerts ?? '—',
      icon: AlertTriangle,
      color: 'text-amber-500',
    },
    {
      title: 'Medium',
      value: stats?.mediumAlerts ?? '—',
      icon: AlertTriangle,
      color: 'text-yellow-500',
    },
    {
      title: 'Low',
      value: stats?.lowAlerts ?? '—',
      icon: AlertTriangle,
      color: 'text-blue-400',
    },
    {
      title: 'Active Incidents',
      value: stats?.activeIncidents ?? '—',
      icon: ShieldAlert,
      color: 'text-red-400',
    },
    {
      title: 'Systems Online',
      value: stats?.systemsOnline ?? '—',
      icon: Server,
      color: 'text-green-500',
    },
    {
      title: 'Systems Offline',
      value: stats?.systemsOffline ?? '—',
      icon: Server,
      color: 'text-gray-500',
    },
  ];

  const SEVERITY_COLORS = {
    critical: '#ef4444',
    high: '#f59e0b',
    medium: '#eab308',
    low: '#3b82f6',
  };

  const PROTOCOL_COLORS = [
    '#06b6d4',
    '#8b5cf6',
    '#f59e0b',
    '#22c55e',
    '#ef4444',
  ];

  if (statsLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-muted-foreground">
          Loading dashboard...
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          SOC Dashboard
        </h1>
        <p className="mt-1 text-muted-foreground">
          Real-time security operations overview
        </p>
      </div>

      {dashboardErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm"
        >
          <p className="font-semibold">Some dashboard data could not be loaded.</p>
          <ul className="mt-2 list-inside list-disc space-y-1">
            {dashboardErrors.map(({ label, error }) => (
              <li key={label}>
                {label}: {error instanceof Error ? error.message : String(error)}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-muted-foreground">
            If the error is 401 Unauthorized, sign out and sign in again.
          </p>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat, index) => {
          const Icon = stat.icon;

          return (
            <motion.div
              key={stat.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card className="border-card-border bg-card">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground">
                        {stat.title}
                      </p>

                      <p className="mt-2 text-3xl font-bold">
                        {stat.value}
                      </p>
                    </div>

                    <Icon
                      className={`h-8 w-8 ${stat.color}`}
                    />
                  </div>

                  {/* Alert trend */}
                  {stat.title === 'Total Alerts' &&
                    stats?.alertsTrend !== undefined && (
                      <div className="mt-3 flex items-center gap-1 text-xs">
                        {stats.alertsTrend > 0 ? (
                          <>
                            <TrendingUp className="h-3 w-3 text-red-500" />
                            <span className="text-red-500">
                              +{stats.alertsTrend}%
                            </span>
                          </>
                        ) : (
                          <>
                            <TrendingDown className="h-3 w-3 text-green-500" />
                            <span className="text-green-500">
                              {stats.alertsTrend}%
                            </span>
                          </>
                        )}

                        <span className="text-muted-foreground">
                          vs last period
                        </span>
                      </div>
                    )}
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Security Events Over Time */}
        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Security Events Over Time
            </CardTitle>
          </CardHeader>

          <CardContent>
            {timeline && timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient
                      id="colorTotal"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#06b6d4"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#06b6d4"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#1e293b"
                  />

                  <XAxis
                    dataKey="timestamp"
                    stroke="#64748b"
                    fontSize={11}
                    tickFormatter={(value) =>
                      format(new Date(value), 'h:mm a')
                    }
                  />

                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                    }}
                    labelStyle={{
                      color: '#e2e8f0',
                    }}
                    labelFormatter={(value) =>
                      format(new Date(value), 'PPpp')
                    }
                  />

                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#06b6d4"
                    fillOpacity={1}
                    fill="url(#colorTotal)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-60 items-center justify-center text-muted-foreground">
                No timeline data
              </div>
            )}
          </CardContent>
        </Card>

        {/* Alert Severity Distribution */}
        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Alert Severity Distribution
            </CardTitle>
          </CardHeader>

          <CardContent>
            {severityDist &&
            severityDist.some((entry) => entry.count > 0) ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={severityDist}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry) =>
                      `${entry.severity}: ${entry.count}`
                    }
                    outerRadius={80}
                    dataKey="count"
                  >
                    {severityDist.map((entry, index) => (
                      <Cell
                        key={`severity-${index}`}
                        fill={
                          SEVERITY_COLORS[
                            entry.severity as keyof typeof SEVERITY_COLORS
                          ] || '#64748b'
                        }
                      />
                    ))}
                  </Pie>

                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-60 items-center justify-center text-muted-foreground">
                No severity data
              </div>
            )}
          </CardContent>
        </Card>

        {/* Protocol Distribution */}
        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Protocol Distribution
            </CardTitle>
          </CardHeader>

          <CardContent>
            {protocolDist && protocolDist.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={protocolDist}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#1e293b"
                  />

                  <XAxis
                    dataKey="protocol"
                    stroke="#64748b"
                    fontSize={11}
                  />

                  <YAxis
                    stroke="#64748b"
                    fontSize={11}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                    }}
                  />

                  <Bar dataKey="count">
                    {protocolDist.map((entry, index) => (
                      <Cell
                        key={`protocol-${index}`}
                        fill={
                          PROTOCOL_COLORS[
                            index % PROTOCOL_COLORS.length
                          ]
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-60 items-center justify-center text-muted-foreground">
                No protocol data
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top Attackers */}
<Card className="border-card-border bg-card">
  <CardHeader>
    <CardTitle className="text-base font-semibold">
      Top Attackers
    </CardTitle>
  </CardHeader>

  <CardContent>
    {topAttackers?.ips && topAttackers.ips.length > 0 ? (
      <div className="space-y-4">
        {topAttackers.ips.slice(0, 5).map((attacker, index) => {
          const maxCount = topAttackers.ips[0]?.count || 1;
          const percentage = (attacker.count / maxCount) * 100;

          return (
            <div
              key={`${attacker.label}-${index}`}
              className="space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    #{index + 1}
                  </span>

                  <span className="truncate font-mono text-sm font-medium">
                    {attacker.label}
                  </span>
                </div>

                <span className="ml-3 shrink-0 text-sm font-semibold">
                  {attacker.count}
                </span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-red-500 transition-all"
                  style={{
                    width: `${percentage}%`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <div className="flex h-48 items-center justify-center text-muted-foreground">
        No attacker data
      </div>
    )}
  </CardContent>
</Card>
</div>

      {/* Live Event Feed */}
      <Card className="border-card-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Live Event Feed
          </CardTitle>
        </CardHeader>

        <CardContent>
          {recentEvents && recentEvents.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-3 pr-4 font-semibold text-muted-foreground">
                      Time
                    </th>

                    <th className="pb-3 pr-4 font-semibold text-muted-foreground">
                      Source
                    </th>

                    <th className="pb-3 pr-4 font-semibold text-muted-foreground">
                      Event Type
                    </th>

                    <th className="pb-3 pr-4 font-semibold text-muted-foreground">
                      Src IP
                    </th>

                    <th className="pb-3 pr-4 font-semibold text-muted-foreground">
                      Dest IP
                    </th>

                    <th className="pb-3 font-semibold text-muted-foreground">
                      Severity
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {recentEvents.map((event) => (
                    <tr
                      key={event.id}
                      className="border-b border-border/50 hover:bg-muted/30"
                    >
                      <td className="py-3 pr-4 font-mono text-xs text-muted-foreground">
                        {format(
                          new Date(event.timestamp),
                          'h:mm:ss a',
                        )}
                      </td>

                      <td className="py-3 pr-4">
                        <span className="rounded bg-secondary px-2 py-1 text-xs">
                          {event.source}
                        </span>
                      </td>

                      <td className="max-w-[320px] py-3 pr-4 text-xs">
                        <span className="line-clamp-2">
                          {event.eventType}
                        </span>
                      </td>

                      <td className="py-3 pr-4 font-mono text-xs">
                        {event.srcIp || '-'}
                      </td>

                      <td className="py-3 pr-4 font-mono text-xs">
                        {event.destIp || '-'}
                      </td>

                      <td className="py-3">
                        {event.severity === 'info' ? (
                          <span className="rounded-full border border-border px-2 py-1 text-xs font-medium">
                            INFO
                          </span>
                        ) : (
                          <SeverityBadge
                            severity={
                              event.severity as
                                | 'critical'
                                | 'high'
                                | 'medium'
                                | 'low'
                            }
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-muted-foreground">
              No recent events
            </div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}