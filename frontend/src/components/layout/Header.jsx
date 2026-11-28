import React from 'react';
import { MenuIcon, RefreshIcon } from '../common/Icons';

export default function Header({
  title = 'Dashboard Overview',
  subtitle = 'Real-time operational CRM and service tracking',
  onOpenMobileMenu,
  onRefresh,
  refreshing = false,
  systemHealth = { status: 'checking', dbConnected: false },
}) {
  return (
    <header className="crm-header">
      <div className="crm-header__left">
        <button
          type="button"
          className="mobile-menu-trigger"
          onClick={onOpenMobileMenu}
          aria-label="Open mobile navigation"
        >
          <MenuIcon />
        </button>
        <div className="header-titles">
          <div className="header-title-badge-row">
            <h1 className="header-title">{title}</h1>
            <span className="header-page-tag">
              {systemHealth.status === 'online' ? 'Live System' : systemHealth.status === 'checking' ? 'Connecting...' : 'Offline'}
            </span>
          </div>
          {subtitle && <p className="header-subtitle">{subtitle}</p>}
        </div>
      </div>

      <div className="crm-header__right">
        {onRefresh && (
          <button
            type="button"
            className={`refresh-btn ${refreshing ? 'refresh-btn--loading' : ''}`}
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh dashboard metrics"
            aria-label="Refresh dashboard data"
          >
            <RefreshIcon className={`refresh-icon ${refreshing ? 'spin-animation' : ''}`} />
            <span className="refresh-label">Refresh Metrics</span>
          </button>
        )}
      </div>
    </header>
  );
}
