import React from 'react';

/**
 * StatCard component displaying an individual CRM KPI metric with visual hierarchy
 */
export default function StatCard({
  title,
  value,
  subtitle,
  icon,
  variant = 'neutral',
  loading = false,
  badge = null,
  percentage = null,
}) {
  const formattedValue = typeof value === 'number' ? value.toLocaleString() : value ?? '0';

  return (
    <div className={`stat-card stat-card--${variant}`}>
      <div className="stat-card__top">
        <span className="stat-card__title">{title}</span>
        {icon && <div className="stat-card__icon-wrapper">{icon}</div>}
      </div>

      <div className="stat-card__body">
        {loading ? (
          <div className="stat-card__skeleton" aria-label="Loading metric..." />
        ) : (
          <div className="stat-card__value-row">
            <span className="stat-card__value">{formattedValue}</span>
            {badge && <span className="stat-card__badge">{badge}</span>}
          </div>
        )}
      </div>

      {percentage !== null && !loading && (
        <div className="stat-card__progress-container">
          <div className="stat-card__progress-track">
            <div
              className={`stat-card__progress-fill stat-card__progress-fill--${variant}`}
              style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
            />
          </div>
          <span className="stat-card__progress-label">{percentage}% of total</span>
        </div>
      )}

      {subtitle && <div className="stat-card__subtitle">{subtitle}</div>}
    </div>
  );
}
