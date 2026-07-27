import { motion } from 'framer-motion';
import { Activity, AlertTriangle, ShieldAlert, Server, TrendingUp, TrendingDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  useGetDashboardStats,
  useGetEventsTimeline,
  useGetSeverityDistribution,
  useGetProtocolDistribution,
  useGetTopAttackers,
  useGetEvents,
} from '@workspace/api-client-react';
import { Area, AreaChart, Pie, PieChart, Bar, BarChart, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend } from 'recharts';
import { SeverityBadge } from '@/components/severity-badge';
import { format } from 'date-fns';

export default function DashboardPage() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats({
    query: { refetchInterval: 15000 },
  });
  const { data: timeline } = useGetEventsTimeline({ query: { refetchInterval: 15000 } });
  const { data: severityDist } = useGetSeverityDistribution({ query: { refetchInterval: 15000 } });
  const { data: protocolDist } = useGetProtocolDistribution({ query: { refetchInterval: 15000 } });
  const { data: topAttackers } = useGetTopAttackers({ query: { refetchInterval: 15000 } });
  const { data: recentEvents } = useGetEvents({ limit: 10 }, { query: { refetchInterval: 15000 } });

  const statCards = [
    {
      title: 'Total Alerts',
      value: stats?.totalAlerts || 0,
      icon: Activity,
      color: 'text-blue-500',
    },
    {
      title: 'Critical',
      value: stats?.criticalAlerts || 0,
      icon: AlertTriangle,
      color: 'text-red-500',
    },
    {
      title: 'High',
      value: stats?.highAlerts || 0,
      icon: AlertTriangle,
      color: 'text-amber-500',
    },
    {
      title: 'Medium',
      value: stats?.mediumAlerts || 0,
      icon: AlertTriangle,
      color: 'text-yellow-500',
    },
    {
      title: 'Low',
      value: stats?.lowAlerts || 0,
      icon: AlertTriangle,
      color: 'text-blue-400',
    },
    {
      title: 'Active Incidents',
      value: stats?.activeIncidents || 0,
      icon: ShieldAlert,
      color: 'text-red-400',
    },
    {
      title: 'Systems Online',
      value: stats?.systemsOnline || 0,
      icon: Server,
      color: 'text-green-500',
    },
    {
      title: 'Systems Offline',
      value: stats?.systemsOffline || 0,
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

  const PROTOCOL_COLORS = ['#06b6d4', '#8b5cf6', '#f59e0b', '#22c55e', '#ef4444'];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div>
        <h1 className="text-3xl font-bold tracking-tight">SOC Dashboard</h1>
        <p className="text-muted-foreground mt-1">Real-time security operations overview</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <motion.div
              key={stat.title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
            >
              <Card className="border-card-border bg-card">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-muted-foreground font-medium">{stat.title}</p>
                      <p className="text-3xl font-bold mt-2">{stat.value}</p>
                    </div>
                    <Icon className={`w-8 h-8 ${stat.color}`} />
                  </div>
                  {stat.title === 'Total Alerts' && stats?.alertsTrend !== undefined && (
                    <div className="flex items-center gap-1 mt-3 text-xs">
                      {stats.alertsTrend > 0 ? (
                        <>
                          <TrendingUp className="w-3 h-3 text-red-500" />
                          <span className="text-red-500">+{stats.alertsTrend}%</span>
                        </>
                      ) : (
                        <>
                          <TrendingDown className="w-3 h-3 text-green-500" />
                          <span className="text-green-500">{stats.alertsTrend}%</span>
                        </>
                      )}
                      <span className="text-muted-foreground">vs last period</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Security Events Over Time</CardTitle>
          </CardHeader>
          <CardContent>
            {timeline && timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={timeline}>
                  <defs>
                    <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis
                    dataKey="timestamp"
                    stroke="#64748b"
                    fontSize={11}
                    tickFormatter={(val) => format(new Date(val), 'HH:mm')}
                  />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                    }}
                    labelStyle={{ color: '#e2e8f0' }}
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
              <div className="h-60 flex items-center justify-center text-muted-foreground">
                No timeline data
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Alert Severity Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {severityDist && severityDist.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={severityDist}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry) => `${entry.severity}: ${entry.count}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {severityDist.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={SEVERITY_COLORS[entry.severity as keyof typeof SEVERITY_COLORS] || '#64748b'}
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
              <div className="h-60 flex items-center justify-center text-muted-foreground">
                No severity data
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Protocol Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {protocolDist && protocolDist.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={protocolDist}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="protocol" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#1e293b',
                      border: '1px solid #334155',
                      borderRadius: '6px',
                    }}
                  />
                  <Bar dataKey="count">
                    {protocolDist.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PROTOCOL_COLORS[index % PROTOCOL_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-60 flex items-center justify-center text-muted-foreground">
                No protocol data
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-card-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Top Attacking Countries</CardTitle>
          </CardHeader>
          <CardContent>
            {topAttackers?.countries && topAttackers.countries.length > 0 ? (
              <div className="space-y-3">
                {topAttackers.countries.slice(0, 5).map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="text-2xl">{item.flag || '🌐'}</span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">{item.label}</span>
                        <span className="text-xs text-muted-foreground">{item.count}</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-red-500"
                          style={{
                            width: `${(item.count / (topAttackers.countries[0]?.count || 1)) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-60 flex items-center justify-center text-muted-foreground">
                No attacker data
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-card-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Live Event Feed</CardTitle>
        </CardHeader>
        <CardContent>
          {recentEvents && recentEvents.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="pb-2 font-semibold text-muted-foreground">Time</th>
                    <th className="pb-2 font-semibold text-muted-foreground">Source</th>
                    <th className="pb-2 font-semibold text-muted-foreground">Event Type</th>
                    <th className="pb-2 font-semibold text-muted-foreground">Src IP</th>
                    <th className="pb-2 font-semibold text-muted-foreground">Dest IP</th>
                    <th className="pb-2 font-semibold text-muted-foreground">Severity</th>
                  </tr>
                </thead>
                <tbody>
                  {recentEvents.map((event) => (
                    <tr key={event.id} className="border-b border-border/50 hover:bg-muted/30">
                      <td className="py-2 font-mono text-xs text-muted-foreground">
                        {format(new Date(event.timestamp), 'HH:mm:ss')}
                      </td>
                      <td className="py-2">
                        <span className="text-xs bg-secondary px-2 py-1 rounded">
                          {event.source}
                        </span>
                      </td>
                      <td className="py-2 text-xs">{event.eventType}</td>
                      <td className="py-2 font-mono text-xs">{event.srcIp || '-'}</td>
                      <td className="py-2 font-mono text-xs">{event.destIp || '-'}</td>
                      <td className="py-2">
                        <SeverityBadge
                          severity={event.severity as 'critical' | 'high' | 'medium' | 'low'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">No recent events</div>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
