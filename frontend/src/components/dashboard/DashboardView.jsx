import React, { useState, useEffect } from 'react';
import StatCard from './StatCard';
import {
  CustomersIcon,
  RequestsIcon,
  ClockIcon,
  WrenchIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
} from '../common/Icons';
import { fetchDashboardStats } from '../../services/api';

export default function DashboardView({ isRefreshing, setRefreshing, onNavigate }) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  // Initial load
  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const data = await fetchDashboardStats();
        if (!ignore) {
          setStats(data);
          setLastUpdated(new Date());
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Unable to connect to the CRM server.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    init();
    return () => {
      ignore = true;
    };
  }, []);

  // Handle external refresh trigger from Header
  useEffect(() => {
    if (!isRefreshing) return;
    let ignore = false;

    async function refresh() {
      try {
        const data = await fetchDashboardStats();
        if (!ignore) {
          setStats(data);
          setLastUpdated(new Date());
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Unable to connect to the CRM server.');
        }
      } finally {
        if (!ignore && setRefreshing) {
          setRefreshing(false);
        }
      }
    }

    refresh();
    return () => {
      ignore = true;
    };
  }, [isRefreshing, setRefreshing]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    fetchDashboardStats()
      .then((data) => {
        setStats(data);
        setLastUpdated(new Date());
      })
      .catch((err) => {
        setError(err.message || 'Unable to connect to the CRM server.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  // Metrics extraction from real backend response
  const totalCustomers = stats?.customers?.total ?? stats?.total_customers ?? 0;
  const totalRequests = stats?.service_requests?.total ?? stats?.total_service_requests ?? 0;
  const overdueCount = stats?.service_requests?.overdue ?? stats?.total_overdue ?? 0;

  const byStatus = stats?.service_requests?.by_status || {};
  const pendingCount = byStatus['Pending'] ?? 0;
  const inProgressCount = byStatus['In Progress'] ?? 0;
  const completedCount = byStatus['Completed'] ?? 0;

  const byPriority = stats?.service_requests?.by_priority || {};
  const lowPriority = byPriority['Low'] ?? 0;
  const mediumPriority = byPriority['Medium'] ?? 0;
  const highPriority = byPriority['High'] ?? 0;
  const criticalPriority = byPriority['Critical'] ?? 0;

  // Real calculations
  const resolutionRate = totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0;
  const pendingPct = totalRequests > 0 ? Math.round((pendingCount / totalRequests) * 100) : 0;
  const inProgressPct = totalRequests > 0 ? Math.round((inProgressCount / totalRequests) * 100) : 0;
  const completedPct = totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0;

  const calcPriorityPct = (count) => (totalRequests > 0 ? Math.round((count / totalRequests) * 100) : 0);

  return (
    <div className="dashboard-content">
      {/* Error Banner */}
      {error && (
        <div className="dashboard-alert dashboard-alert--error" role="alert">
          <div className="dashboard-alert__icon">
            <AlertTriangleIcon />
          </div>
          <div className="dashboard-alert__body">
            <h3 className="dashboard-alert__title">Failed to load dashboard statistics</h3>
            <p className="dashboard-alert__message">{error}</p>
          </div>
          <button type="button" className="dashboard-alert__retry-btn" onClick={handleRetry}>
            Retry
          </button>
        </div>
      )}

      {/* Operational Overview Top Hero Banner */}
      <section className="dashboard-hero" aria-label="System Operational Health">
        <div className="dashboard-hero__content">
          <div className="dashboard-hero__status-pill">
            <span className="live-pulse" />
            <span>Operational Service Metrics</span>
          </div>
          <h2 className="dashboard-hero__title">Enterprise Operations & Service Queue</h2>
          <p className="dashboard-hero__subtitle">
            Real-time telemetry on customer account volume, workload throughput, and overdue tracking.
          </p>
        </div>

        <div className="dashboard-hero__kpis">
          <div className="hero-kpi-item">
            <span className="hero-kpi-label">Resolution Rate</span>
            <span className="hero-kpi-val">{loading ? '—' : `${resolutionRate}%`}</span>
            <span className="hero-kpi-sub">{completedCount} of {totalRequests} tickets resolved</span>
          </div>

          <div className={`hero-kpi-item ${criticalPriority > 0 ? 'hero-kpi-item--alert' : ''}`}>
            <span className="hero-kpi-label">Critical Priority</span>
            <span className="hero-kpi-val">{loading ? '—' : criticalPriority}</span>
            <span className="hero-kpi-sub">
              {criticalPriority > 0 ? `${criticalPriority} urgent dispatch required` : 'Queue optimal'}
            </span>
          </div>

          <div className="hero-kpi-item">
            <span className="hero-kpi-label">High Priority</span>
            <span className="hero-kpi-val">{loading ? '—' : highPriority}</span>
            <span className="hero-kpi-sub">Active high-tier queue</span>
          </div>

          <div className={`hero-kpi-item ${overdueCount > 0 ? 'hero-kpi-item--alert' : ''}`}>
            <span className="hero-kpi-label">Overdue Requests</span>
            <span className="hero-kpi-val">
              {loading ? '—' : overdueCount}
            </span>
            <span className="hero-kpi-sub">
              {overdueCount > 0 ? `${overdueCount} past due deadline` : 'No overdue requests'}
            </span>
          </div>

          {lastUpdated && (
            <div className="hero-kpi-item hero-kpi-item--meta">
              <span className="hero-kpi-label">Last Synced</span>
              <span className="hero-kpi-time">
                {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="hero-kpi-sub">Auto-synced</span>
            </div>
          )}
        </div>
      </section>

      {/* Primary Summary Stat Cards Grid */}
      <section className="stats-grid-section" aria-label="Key Performance Indicators">
        <div className="section-header">
          <h3 className="section-title">Core Performance Indicators</h3>
          <span className="section-badge">Live PostgreSQL Metrics</span>
        </div>

        <div className="stats-grid">
          {/* Card 1: Total Customers */}
          <StatCard
            title="Total Registered Customers"
            value={totalCustomers}
            subtitle="Verified client accounts in directory"
            variant="customers"
            icon={<CustomersIcon />}
            loading={loading}
          />

          {/* Card 2: Total Service Requests */}
          <StatCard
            title="Total Service Requests"
            value={totalRequests}
            subtitle="Cumulative ticketing workload logged"
            variant="requests"
            icon={<RequestsIcon />}
            loading={loading}
          />

          {/* Card 3: Pending */}
          <StatCard
            title="Pending Triage"
            value={pendingCount}
            subtitle="Awaiting initial assignment & review"
            variant="pending"
            icon={<ClockIcon />}
            loading={loading}
            percentage={pendingPct}
            badge="Triage"
          />

          {/* Card 4: In Progress */}
          <StatCard
            title="In Active Resolution"
            value={inProgressCount}
            subtitle="Currently undergoing active engineering"
            variant="in-progress"
            icon={<WrenchIcon />}
            loading={loading}
            percentage={inProgressPct}
            badge="In Flight"
          />

          {/* Card 5: Completed */}
          <StatCard
            title="Closed & Resolved"
            value={completedCount}
            subtitle="Successfully verified resolutions"
            variant="completed"
            icon={<CheckCircleIcon />}
            loading={loading}
            percentage={completedPct}
            badge="Resolved"
          />

          {/* Card 6: Overdue */}
          <StatCard
            title="Overdue Requests"
            value={overdueCount}
            subtitle={overdueCount > 0 ? 'Target completion deadline expired' : 'No tickets past deadline'}
            variant="overdue"
            icon={<AlertTriangleIcon />}
            loading={loading}
            badge={overdueCount > 0 ? 'Action Required' : 'On Schedule'}
          />
        </div>
      </section>

      {/* Two-Column Deep-Dive Grid: Priority Breakdown & Lifecycle Overview */}
      <section className="operational-panels-grid" aria-label="Operational Distribution Panels">
        {/* Left Panel: Urgency & Priority Breakdown */}
        <div className="panel-card">
          <div className="panel-card__header">
            <div>
              <h3 className="panel-card__title">Urgency & Priority Distribution</h3>
              <p className="panel-card__subtitle">Workload distribution across ticket priority tiers</p>
            </div>
            <span className="panel-card__tag">{totalRequests} Total Items</span>
          </div>

          <div className="priority-bars-list">
            {/* Critical */}
            <div className="priority-bar-item">
              <div className="priority-bar-item__meta">
                <span className="priority-name priority-name--critical">
                  <span className="priority-dot priority-dot--critical" />
                  <span>P1 — Critical Urgency</span>
                </span>
                <span className="priority-stats">
                  <strong>{criticalPriority}</strong> tickets ({calcPriorityPct(criticalPriority)}%)
                </span>
              </div>
              <div className="priority-progress-track">
                <div
                  className="priority-progress-fill priority-progress-fill--critical"
                  style={{ width: `${calcPriorityPct(criticalPriority)}%` }}
                />
              </div>
            </div>

            {/* High */}
            <div className="priority-bar-item">
              <div className="priority-bar-item__meta">
                <span className="priority-name priority-name--high">
                  <span className="priority-dot priority-dot--high" />
                  <span>P2 — High Priority</span>
                </span>
                <span className="priority-stats">
                  <strong>{highPriority}</strong> tickets ({calcPriorityPct(highPriority)}%)
                </span>
              </div>
              <div className="priority-progress-track">
                <div
                  className="priority-progress-fill priority-progress-fill--high"
                  style={{ width: `${calcPriorityPct(highPriority)}%` }}
                />
              </div>
            </div>

            {/* Medium */}
            <div className="priority-bar-item">
              <div className="priority-bar-item__meta">
                <span className="priority-name priority-name--medium">
                  <span className="priority-dot priority-dot--medium" />
                  <span>P3 — Medium Priority</span>
                </span>
                <span className="priority-stats">
                  <strong>{mediumPriority}</strong> tickets ({calcPriorityPct(mediumPriority)}%)
                </span>
              </div>
              <div className="priority-progress-track">
                <div
                  className="priority-progress-fill priority-progress-fill--medium"
                  style={{ width: `${calcPriorityPct(mediumPriority)}%` }}
                />
              </div>
            </div>

            {/* Low */}
            <div className="priority-bar-item">
              <div className="priority-bar-item__meta">
                <span className="priority-name priority-name--low">
                  <span className="priority-dot priority-dot--low" />
                  <span>P4 — Low Priority</span>
                </span>
                <span className="priority-stats">
                  <strong>{lowPriority}</strong> tickets ({calcPriorityPct(lowPriority)}%)
                </span>
              </div>
              <div className="priority-progress-track">
                <div
                  className="priority-progress-fill priority-progress-fill--low"
                  style={{ width: `${calcPriorityPct(lowPriority)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel: Resolution Pipeline & Quick Actions */}
        <div className="panel-card">
          <div className="panel-card__header">
            <div>
              <h3 className="panel-card__title">Lifecycle Pipeline Status</h3>
              <p className="panel-card__subtitle">Ticket progression through triage and resolution</p>
            </div>
            <span className="panel-card__tag panel-card__tag--success">{resolutionRate}% Resolved</span>
          </div>

          <div className="pipeline-steps">
            <div className="pipeline-step">
              <div className="pipeline-step__icon pipeline-step__icon--pending">
                <ClockIcon className="w-4 h-4" />
              </div>
              <div className="pipeline-step__info">
                <span className="pipeline-step__title">Triage & Pending</span>
                <span className="pipeline-step__desc">Requests queued for technician assignment</span>
              </div>
              <span className="pipeline-step__badge pipeline-step__badge--pending">{pendingCount}</span>
            </div>

            <div className="pipeline-step">
              <div className="pipeline-step__icon pipeline-step__icon--progress">
                <WrenchIcon className="w-4 h-4" />
              </div>
              <div className="pipeline-step__info">
                <span className="pipeline-step__title">Active Investigation</span>
                <span className="pipeline-step__desc">In-flight diagnostic and maintenance tasks</span>
              </div>
              <span className="pipeline-step__badge pipeline-step__badge--progress">{inProgressCount}</span>
            </div>

            <div className="pipeline-step">
              <div className="pipeline-step__icon pipeline-step__icon--completed">
                <CheckCircleIcon className="w-4 h-4" />
              </div>
              <div className="pipeline-step__info">
                <span className="pipeline-step__title">Closed & Verified</span>
                <span className="pipeline-step__desc">Successfully completed and archived</span>
              </div>
              <span className="pipeline-step__badge pipeline-step__badge--completed">{completedCount}</span>
            </div>
          </div>

          {/* Quick Operations Links */}
          <div className="panel-quick-actions">
            <span className="quick-actions-title">DIRECT MODULE NAVIGATION</span>
            <div className="quick-actions-buttons">
              <button
                type="button"
                className="quick-action-btn"
                onClick={() => onNavigate && onNavigate('requests')}
              >
                <span>Open Service Queue</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                className="quick-action-btn"
                onClick={() => onNavigate && onNavigate('customers')}
              >
                <span>View Customer Directory</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
