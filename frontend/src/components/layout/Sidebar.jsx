import React from 'react';
import { DashboardIcon, CustomersIcon, RequestsIcon, CloseIcon } from '../common/Icons';

export default function Sidebar({
  activeTab,
  onSelectTab,
  isOpen,
  onClose,
  systemHealth = { status: 'checking', dbConnected: false },
}) {
  const navItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: <DashboardIcon className="nav-icon" />,
    },
    {
      id: 'customers',
      label: 'Customers',
      icon: <CustomersIcon className="nav-icon" />,
    },
    {
      id: 'requests',
      label: 'Service Requests',
      icon: <RequestsIcon className="nav-icon" />,
    },
  ];

  return (
    <>
      {/* Mobile background overlay */}
      {isOpen && (
        <div
          className="sidebar-overlay"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`crm-sidebar ${isOpen ? 'crm-sidebar--open' : ''}`}>
        {/* Brand header */}
        <div className="crm-sidebar__brand">
          <div className="brand-logo">
            <span className="brand-icon">SD</span>
            <div className="brand-text">
              <span className="brand-title">ServiceDesk</span>
              <span className="brand-badge">CRM</span>
            </div>
          </div>
          <button
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close sidebar navigation"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="crm-sidebar__nav">
          <div className="nav-section-label">MAIN NAVIGATION</div>
          <ul className="nav-list">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <li key={item.id} className="nav-item">
                  <button
                    className={`nav-button ${isActive ? 'nav-button--active' : ''}`}
                    onClick={() => {
                      onSelectTab(item.id);
                      if (onClose) onClose();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="nav-button__icon">{item.icon}</span>
                    <span className="nav-button__label">{item.label}</span>
                    {isActive && <span className="nav-button__indicator" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Sidebar footer status */}
        <div className="crm-sidebar__footer">
          <div className="system-status-indicator">
            <span className={`status-dot status-dot--${systemHealth.status}`} />
            <div className="status-meta">
              <span className="status-name">
                {systemHealth.status === 'online'
                  ? 'System Online'
                  : systemHealth.status === 'checking'
                  ? 'Checking Health...'
                  : 'System Offline'}
              </span>
              <span className="status-sub">
                {systemHealth.dbConnected ? 'PostgreSQL Connected' : 'Database Disconnected'}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
