import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Percent,
  PhoneCall,
  Plus,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { dashboardApi, parseApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import { StatusBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateViews';
import { formatDate, formatDateTime } from '../utils/format';

const STATUS_COLORS = {
  New: '#2563eb',
  Contacted: '#d97706',
  Converted: '#059669',
  Lost: '#dc2626',
};

const SOURCE_COLORS = ['#2563eb', '#7c3aed', '#0d9488'];

export default function DashboardPage() {
  const { user, isAdmin } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.stats();
      setStats(res.data);
    } catch (err) {
      setError(parseApiError(err, 'Failed to load dashboard metrics.').message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  if (loading) {
    return <LoadingState message="Loading dashboard analytics..." />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadStats} />;
  }

  const statusCounts = stats?.status_counts || {};
  const sourceCounts = stats?.source_counts || {};

  const statusChartData = Object.entries(statusCounts).map(([name, count]) => ({
    name,
    count,
    fill: STATUS_COLORS[name] || '#64748b',
  }));

  const sourceChartData = Object.entries(sourceCounts).map(([name, value]) => ({
    name,
    value,
  }));

  const hasSourceData = sourceChartData.some((d) => d.value > 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Welcome back, {user?.first_name || user?.username}</h2>
          <p className="page-subtitle">
            {isAdmin
              ? 'Organization-wide overview of leads, conversions, and team follow-ups.'
              : 'Your personal pipeline summary for leads assigned to you.'}
          </p>
        </div>
        <div className="header-actions">
          <Link to="/leads" className="btn btn-secondary">
            View All Leads
          </Link>
          {isAdmin && (
            <Link to="/leads/new" className="btn btn-primary">
              <Plus size={16} />
              Add Lead
            </Link>
          )}
        </div>
      </div>

      {stats?.overdue_followups_count > 0 && (
        <div
          className="alert alert-danger"
          style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={17} style={{ flexShrink: 0 }} />
            <span>
              You have <strong>{stats.overdue_followups_count}</strong> overdue follow-up
              {stats.overdue_followups_count > 1 ? 's' : ''} requiring immediate attention.
            </span>
          </div>
          <Link to="/leads?overdue=true" className="btn btn-secondary btn-sm">
            Review Now
            <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="stats-grid">
        <StatCard
          label="Total Leads"
          value={stats?.total_leads ?? 0}
          icon={Users}
          tone="slate"
          helper={isAdmin ? 'All enquiries' : 'Assigned to you'}
        />
        <StatCard
          label="New"
          value={statusCounts.New ?? 0}
          icon={Sparkles}
          tone="blue"
          helper="Awaiting outreach"
        />
        <StatCard
          label="Contacted"
          value={statusCounts.Contacted ?? 0}
          icon={PhoneCall}
          tone="amber"
          helper="In active talks"
        />
        <StatCard
          label="Converted"
          value={statusCounts.Converted ?? 0}
          icon={CheckCircle2}
          tone="green"
          helper="Won clients"
        />
        <StatCard
          label="Lost"
          value={statusCounts.Lost ?? 0}
          icon={XCircle}
          tone="red"
          helper="Closed lost"
        />
        <StatCard
          label="Conversion Rate"
          value={`${stats?.conversion_rate ?? 0}%`}
          icon={Percent}
          tone="indigo"
          helper="Converted / Total"
        />
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Leads by Status</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pipeline distribution</span>
          </div>
          <div className="card-body" style={{ height: 300 }}>
            {stats?.total_leads > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusChartData} margin={{ top: 10, right: 16, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Bar dataKey="count" name="Leads" radius={[6, 6, 0, 0]} maxBarSize={56}>
                    {statusChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState title="No status data yet" description="Add leads to visualize your pipeline stages." />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Leads by Source</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Acquisition channels</span>
          </div>
          <div className="card-body" style={{ height: 300 }}>
            {hasSourceData ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sourceChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={62}
                    outerRadius={96}
                    paddingAngle={4}
                  >
                    {sourceChartData.map((entry, idx) => (
                      <Cell key={entry.name} fill={SOURCE_COLORS[idx % SOURCE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Legend verticalAlign="bottom" height={32} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState title="No source data yet" description="Source breakdown will appear once leads are added." />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Panels: Upcoming/Overdue Follow-ups & Recent Activity */}
      <div className="dashboard-bottom-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <CalendarClock size={16} color="#2563eb" />
              Follow-up Reminders
            </h3>
            <Link to="/leads" style={{ fontSize: 12.5, color: 'var(--primary)', fontWeight: 600 }}>
              Manage leads
            </Link>
          </div>
          <div className="card-body">
            {stats?.upcoming_followups?.length > 0 ? (
              <div className="followup-list">
                {stats.upcoming_followups.map((item) => (
                  <Link
                    key={item.id}
                    to={`/leads/${item.lead}`}
                    className={`followup-item ${item.is_overdue ? 'overdue' : ''}`}
                    style={{ textDecoration: 'none' }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-primary)', marginBottom: 3 }}>
                        {item.lead_name}
                      </div>
                      <p className="followup-note" style={{ fontWeight: 400, marginBottom: 6 }}>
                        {item.note}
                      </p>
                      <div className="followup-meta">
                        <span className={`badge ${item.is_overdue ? 'badge-overdue' : 'badge-upcoming'}`}>
                          {item.is_overdue ? 'Overdue' : 'Scheduled'} · {formatDate(item.follow_up_date)}
                        </span>
                      </div>
                    </div>
                    <ArrowRight size={15} color="#94a3b8" style={{ flexShrink: 0, marginTop: 4 }} />
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="All caught up!"
                description="No pending or overdue follow-up reminders."
              />
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Activity size={16} color="#2563eb" />
              Recent Activity
            </h3>
          </div>
          <div className="card-body">
            {stats?.recent_activities?.length > 0 ? (
              <div className="timeline">
                {stats.recent_activities.map((act) => (
                  <div className="timeline-item" key={act.id}>
                    <span className="timeline-dot" />
                    <div className="timeline-content">
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: 13 }}>
                        <Link
                          to={`/leads/${act.lead}`}
                          style={{ fontWeight: 600, color: 'var(--text-primary)' }}
                        >
                          {act.lead_name}
                        </Link>
                        {act.previous_status ? (
                          <>
                            <span style={{ color: 'var(--text-muted)' }}>moved from</span>
                            <StatusBadge status={act.previous_status} />
                            <span style={{ color: 'var(--text-muted)' }}>to</span>
                            <StatusBadge status={act.new_status} />
                          </>
                        ) : (
                          <>
                            <span style={{ color: 'var(--text-muted)' }}>created as</span>
                            <StatusBadge status={act.new_status} />
                          </>
                        )}
                      </div>
                      <div className="timeline-meta">
                        By {act.changed_by_name} · {formatDateTime(act.changed_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Activity}
                title="No activity yet"
                description="Status changes across your leads will be recorded here."
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
