import React, { useState, useEffect, useRef } from 'react';
import {
  SearchIcon,
  PlusIcon,
  EditIcon,
  TrashIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  AlertTriangleIcon,
  CloseIcon,
  RefreshIcon,
  BuildingIcon,
  CalendarIcon,
  RequestsIcon,
  HistoryIcon,
  FilterIcon,
  ClockIcon,
  WrenchIcon,
  CheckCircleIcon,
} from '../common/Icons';
import ServiceRequestModal from './ServiceRequestModal';
import DeleteRequestConfirmModal from './DeleteRequestConfirmModal';
import ServiceHistoryModal from './ServiceHistoryModal';
import { fetchServiceRequests, fetchDashboardStats, fetchTechnicians } from '../../services/api';

function formatDisplayDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function StatusPill({ status }) {
  if (!status) return null;
  const normalized = status.toLowerCase().replace(/\s+/g, '-');
  return (
    <span className={`status-pill status-pill--${normalized}`}>
      <span className="status-dot" />
      <span>{status}</span>
    </span>
  );
}

function PriorityPill({ priority }) {
  if (!priority) return null;
  const normalized = priority.toLowerCase();
  return (
    <span className={`priority-pill priority-pill--${normalized}`}>
      <span>{priority}</span>
    </span>
  );
}

function OverduePill({ isOverdue, dueDate }) {
  if (isOverdue) {
    return (
      <span className="overdue-pill overdue-pill--overdue" title="Due date has passed and ticket is not Completed">
        Overdue
      </span>
    );
  }
  if (dueDate) {
    return (
      <span className="overdue-pill overdue-pill--ontrack" title="Resolution due date is in the future">
        On Track
      </span>
    );
  }
  return <span className="overdue-pill overdue-pill--none">—</span>;
}

export default function ServiceRequestList() {
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  // Filter states
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [impactFilter, setImpactFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [overdueFilter, setOverdueFilter] = useState('');
  const [technicianFilter, setTechnicianFilter] = useState('');
  const [technicianOptions, setTechnicianOptions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [summaryStats, setSummaryStats] = useState(null);

  // Load registered technicians for filter dropdown
  useEffect(() => {
    let ignore = false;
    async function loadTechOptions() {
      try {
        const data = await fetchTechnicians();
        if (!ignore) {
          setTechnicianOptions(data || []);
        }
      } catch {
        if (!ignore) {
          setTechnicianOptions([]);
        }
      }
    }
    loadTechOptions();
    return () => {
      ignore = true;
    };
  }, []);

  // Load compact real summary metrics
  useEffect(() => {
    let ignore = false;
    async function loadSummary() {
      try {
        const statsData = await fetchDashboardStats();
        if (!ignore) {
          setSummaryStats(statsData);
        }
      } catch {
        // silent fallback
      }
    }
    loadSummary();
    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState(null);

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [ticketToDelete, setTicketToDelete] = useState(null);

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyTicket, setHistoryTicket] = useState(null);

  // Toast notice
  const [toast, setToast] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Data fetching effect
  useEffect(() => {
    let ignore = false;
    async function fetchRequestsData() {
      try {
        const response = await fetchServiceRequests({
          page: pagination.page,
          limit: pagination.limit,
          search: activeSearch,
          status: statusFilter,
          priority: priorityFilter,
          impact: impactFilter,
          urgency: urgencyFilter,
          overdue: overdueFilter,
          technician_id: technicianFilter,
        });

        if (!ignore) {
          setRequests(response.data);
          setPagination(response.pagination);
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Failed to load service requests from server.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchRequestsData();
    return () => {
      ignore = true;
    };
  }, [
    pagination.page,
    pagination.limit,
    activeSearch,
    statusFilter,
    priorityFilter,
    impactFilter,
    urgencyFilter,
    overdueFilter,
    technicianFilter,
    refreshKey,
  ]);

  // Debounced search input handler
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput.trim() !== activeSearch) {
        setLoading(true);
        setActiveSearch(searchInput.trim());
        setPagination((prev) => ({ ...prev, page: 1 }));
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, activeSearch]);

  const handleRefresh = () => {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim() !== activeSearch) {
      setLoading(true);
      setActiveSearch(searchInput.trim());
      setPagination((prev) => ({ ...prev, page: 1 }));
    }
  };

  const handleClearSearch = () => {
    setLoading(true);
    setSearchInput('');
    setActiveSearch('');
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleStatusFilterChange = (e) => {
    setLoading(true);
    setStatusFilter(e.target.value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handlePriorityFilterChange = (e) => {
    setLoading(true);
    setPriorityFilter(e.target.value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleOverdueFilterChange = (e) => {
    setLoading(true);
    setOverdueFilter(e.target.value);
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleClearAllFilters = () => {
    setLoading(true);
    setSearchInput('');
    setActiveSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setImpactFilter('');
    setUrgencyFilter('');
    setOverdueFilter('');
    setTechnicianFilter('');
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const hasActiveFilters = Boolean(
    activeSearch ||
      statusFilter ||
      priorityFilter ||
      impactFilter ||
      urgencyFilter ||
      overdueFilter ||
      technicianFilter
  );

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages && newPage !== pagination.page) {
      setLoading(true);
      setPagination((prev) => ({ ...prev, page: newPage }));
    }
  };

  const handleLimitChange = (e) => {
    const newLimit = parseInt(e.target.value, 10);
    setLoading(true);
    setPagination((prev) => ({ ...prev, limit: newLimit, page: 1 }));
  };

  // Add / Edit handlers
  const handleOpenCreateModal = () => {
    setSelectedTicket(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (ticket) => {
    setSelectedTicket(ticket);
    setIsModalOpen(true);
  };

  const handleModalSuccess = (ticket, actionType) => {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
    showToast(
      actionType === 'created'
        ? `Service request #${ticket.id} created successfully.`
        : `Service request #${ticket.id} updated successfully.`
    );
  };

  // Delete handlers
  const handleOpenDeleteModal = (ticket) => {
    setTicketToDelete(ticket);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteSuccess = (id) => {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
    showToast(`Service request #${id} deleted successfully.`);
  };

  // History handler
  const handleOpenHistoryModal = (ticket) => {
    setHistoryTicket(ticket);
    setIsHistoryModalOpen(true);
  };

  const startEntry = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(pagination.page * pagination.limit, pagination.total);

  // Real metrics calculated from backend dashboard stats
  const totalReq = summaryStats?.service_requests?.total ?? pagination.total ?? 0;
  const pendingReq = summaryStats?.service_requests?.by_status?.Pending ?? 0;
  const inProgressReq = summaryStats?.service_requests?.by_status?.['In Progress'] ?? 0;
  const completedReq = summaryStats?.service_requests?.by_status?.Completed ?? 0;
  const overdueReq = summaryStats?.service_requests?.overdue ?? 0;

  return (
    <div className="requests-view">
      {/* Toast Notice */}
      {toast && (
        <div className={`toast-notification toast-notification--${toast.type}`} role="status">
          <span className="toast-notification__text">{toast.message}</span>
          <button
            type="button"
            className="toast-notification__close"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact 5-Metric Summary Section */}
      <div className="requests-summary-grid">
        {/* 1. Total Requests */}
        <button
          type="button"
          className={`req-summary-card ${
            !statusFilter && !overdueFilter ? 'req-summary-card--active' : ''
          }`}
          onClick={handleClearAllFilters}
          title="Click to view all requests"
        >
          <div className="req-summary-card__icon req-summary-card__icon--total">
            <RequestsIcon className="w-5 h-5" />
          </div>
          <div className="req-summary-card__content">
            <span className="req-summary-card__label">Total Requests</span>
            <span className="req-summary-card__val">{totalReq}</span>
            <span className="req-summary-card__sub">All recorded tickets</span>
          </div>
        </button>

        {/* 2. Pending */}
        <button
          type="button"
          className={`req-summary-card ${
            statusFilter === 'Pending' ? 'req-summary-card--active' : ''
          }`}
          onClick={() => {
            setLoading(true);
            setStatusFilter('Pending');
            setOverdueFilter('');
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          title="Filter by Pending tickets"
        >
          <div className="req-summary-card__icon req-summary-card__icon--pending">
            <ClockIcon className="w-5 h-5" />
          </div>
          <div className="req-summary-card__content">
            <span className="req-summary-card__label">Pending</span>
            <span className="req-summary-card__val">{pendingReq}</span>
            <span className="req-summary-card__sub">Awaiting triage</span>
          </div>
        </button>

        {/* 3. In Progress */}
        <button
          type="button"
          className={`req-summary-card ${
            statusFilter === 'In Progress' ? 'req-summary-card--active' : ''
          }`}
          onClick={() => {
            setLoading(true);
            setStatusFilter('In Progress');
            setOverdueFilter('');
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          title="Filter by In Progress tickets"
        >
          <div className="req-summary-card__icon req-summary-card__icon--progress">
            <WrenchIcon className="w-5 h-5" />
          </div>
          <div className="req-summary-card__content">
            <span className="req-summary-card__label">In Progress</span>
            <span className="req-summary-card__val">{inProgressReq}</span>
            <span className="req-summary-card__sub">Active resolution</span>
          </div>
        </button>

        {/* 4. Completed */}
        <button
          type="button"
          className={`req-summary-card ${
            statusFilter === 'Completed' ? 'req-summary-card--active' : ''
          }`}
          onClick={() => {
            setLoading(true);
            setStatusFilter('Completed');
            setOverdueFilter('');
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          title="Filter by Completed tickets"
        >
          <div className="req-summary-card__icon req-summary-card__icon--completed">
            <CheckCircleIcon className="w-5 h-5" />
          </div>
          <div className="req-summary-card__content">
            <span className="req-summary-card__label">Completed</span>
            <span className="req-summary-card__val">{completedReq}</span>
            <span className="req-summary-card__sub">Closed tickets</span>
          </div>
        </button>

        {/* 5. Overdue */}
        <button
          type="button"
          className={`req-summary-card ${
            overdueReq > 0 ? 'req-summary-card--alert' : ''
          } ${overdueFilter === 'true' ? 'req-summary-card--active' : ''}`}
          onClick={() => {
            setLoading(true);
            setOverdueFilter('true');
            setStatusFilter('');
            setPagination((prev) => ({ ...prev, page: 1 }));
          }}
          title="Filter by Overdue tickets"
        >
          <div className="req-summary-card__icon req-summary-card__icon--overdue">
            <AlertTriangleIcon className="w-5 h-5" />
          </div>
          <div className="req-summary-card__content">
            <span className="req-summary-card__label">SLA Overdue</span>
            <span className="req-summary-card__val">{overdueReq}</span>
            <span className="req-summary-card__sub">{overdueReq > 0 ? 'Action required' : 'Compliant'}</span>
          </div>
        </button>
      </div>

      {/* Toolbar & Filters */}
      <div className="requests-toolbar">
        {/* Top row: Search input & Action Buttons */}
        <div className="requests-toolbar__top">
          <form onSubmit={handleSearchSubmit} className="requests-search-form">
            <div className="search-input-wrapper">
              <span className="search-icon">
                <SearchIcon />
              </span>
              <input
                type="text"
                className="search-input"
                placeholder="Search requests by title, description, or customer..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search service requests"
              />
              {searchInput && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={handleClearSearch}
                  aria-label="Clear search input"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              )}
            </div>
          </form>

          <div className="toolbar-actions">
            <button
              type="button"
              className="btn btn--secondary btn--refresh"
              onClick={handleRefresh}
              disabled={loading}
              title="Refresh service requests"
            >
              <RefreshIcon className={loading ? 'spin-animation' : ''} />
              <span className="btn-label-desktop">Refresh</span>
            </button>

            <button
              type="button"
              className="btn btn--primary"
              onClick={handleOpenCreateModal}
            >
              <PlusIcon />
              <span>Create Request</span>
            </button>
          </div>
        </div>

        {/* Bottom row: Filter Dropdowns */}
        <div className="requests-filters-bar">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted mr-1">
            <FilterIcon className="w-3.5 h-3.5" />
            <span>Filters:</span>
          </div>

          {/* Status Filter */}
          <div className="filter-group">
            <label htmlFor="filter-status" className="filter-label">
              Status:
            </label>
            <select
              id="filter-status"
              className="filter-select"
              value={statusFilter}
              onChange={handleStatusFilterChange}
            >
              <option value="">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div className="filter-divider" />

          {/* Priority Filter */}
          <div className="filter-group">
            <label htmlFor="filter-priority" className="filter-label">
              Priority:
            </label>
            <select
              id="filter-priority"
              className="filter-select"
              value={priorityFilter}
              onChange={handlePriorityFilterChange}
            >
              <option value="">All Priorities</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Critical">Critical</option>
            </select>
          </div>

          <div className="filter-divider" />

          {/* Overdue Filter */}
          <div className="filter-group">
            <label htmlFor="filter-overdue" className="filter-label">
              Timeline:
            </label>
            <select
              id="filter-overdue"
              className="filter-select"
              value={overdueFilter}
              onChange={handleOverdueFilterChange}
            >
              <option value="">All Schedules</option>
              <option value="true">Overdue Only</option>
              <option value="false">On Track Only</option>
            </select>
          </div>

          <div className="filter-divider" />

          {/* Technician Filter */}
          <div className="filter-group">
            <label htmlFor="filter-technician" className="filter-label">
              Technician:
            </label>
            <select
              id="filter-technician"
              className="filter-select"
              value={technicianFilter}
              onChange={(e) => {
                setLoading(true);
                setTechnicianFilter(e.target.value);
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
            >
              <option value="">All Technicians</option>
              <option value="unassigned">Unassigned Only</option>
              {technicianOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-divider" />

          {/* Impact Filter */}
          <div className="filter-group">
            <label htmlFor="filter-impact" className="filter-label">
              Impact:
            </label>
            <select
              id="filter-impact"
              className="filter-select"
              value={impactFilter}
              onChange={(e) => {
                setLoading(true);
                setImpactFilter(e.target.value);
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
            >
              <option value="">All Impacts</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div className="filter-divider" />

          {/* Urgency Filter */}
          <div className="filter-group">
            <label htmlFor="filter-urgency" className="filter-label">
              Urgency:
            </label>
            <select
              id="filter-urgency"
              className="filter-select"
              value={urgencyFilter}
              onChange={(e) => {
                setLoading(true);
                setUrgencyFilter(e.target.value);
                setPagination((prev) => ({ ...prev, page: 1 }));
              }}
            >
              <option value="">All Urgencies</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          {/* Clear Filters Button */}
          {hasActiveFilters && (
            <button
              type="button"
              className="btn-clear-filters"
              onClick={handleClearAllFilters}
            >
              <CloseIcon className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="dashboard-alert dashboard-alert--error" role="alert">
          <div className="dashboard-alert__icon">
            <AlertTriangleIcon />
          </div>
          <div className="dashboard-alert__body">
            <h3 className="dashboard-alert__title">Failed to load service requests</h3>
            <p className="dashboard-alert__message">{error}</p>
          </div>
          <button
            type="button"
            className="dashboard-alert__retry-btn"
            onClick={handleRefresh}
          >
            Retry
          </button>
        </div>
      )}

      {/* Requests Table */}
      <div className="table-card">
        <div className="table-responsive">
          <table className="crm-table">
            <thead>
              <tr>
                <th scope="col" className="th-req-id">ID</th>
                <th scope="col" className="th-req-title">Title & Details</th>
                <th scope="col" className="th-req-customer">Customer</th>
                <th scope="col" className="th-req-tech">Technician</th>
                <th scope="col" className="th-req-status">Status</th>
                <th scope="col" className="th-req-priority">Priority</th>
                <th scope="col" className="th-req-due">Due Date</th>
                <th scope="col" className="th-req-overdue">Timeline</th>
                <th scope="col" className="th-req-actions text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* Loading Skeletons */}
              {loading &&
                Array.from({ length: pagination.limit || 5 }).map((_, idx) => (
                  <tr key={`req-skeleton-${idx}`} className="tr-skeleton">
                    <td>
                      <div className="skeleton skeleton--text" style={{ width: '40px' }} />
                    </td>
                    <td>
                      <div className="skeleton skeleton--title" />
                      <div className="skeleton skeleton--text" style={{ width: '75%' }} />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--badge" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--badge" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--badge" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--badge" />
                    </td>
                    <td className="text-right">
                      <div className="skeleton skeleton--actions" />
                    </td>
                  </tr>
                ))}

              {/* Data Rows */}
              {!loading && requests.length > 0 &&
                requests.map((sr) => (
                  <tr key={sr.id} className="customer-row">
                    {/* ID */}
                    <td className="td-req-id">
                      <span className="req-id-badge">#{sr.id}</span>
                    </td>

                    {/* Title & Excerpt */}
                    <td className="td-req-title">
                      <div className="req-title-cell">
                        <span className="req-title-text" title={sr.title}>
                          {sr.title}
                        </span>
                        <span className="req-desc-preview" title={sr.description}>
                          {sr.description}
                        </span>
                      </div>
                    </td>

                    {/* Customer Info */}
                    <td className="td-req-customer">
                      <div className="req-customer-cell">
                        <span className="req-customer-name">
                          {sr.customer_name || '—'}
                        </span>
                        <span className="req-customer-org">
                          <BuildingIcon className="w-3 h-3 text-muted" />
                          <span>{sr.customer_organisation || '—'}</span>
                        </span>
                      </div>
                    </td>

                    {/* Assigned Technician */}
                    <td className="td-req-tech">
                      {sr.technician_name ? (
                        <div className="req-tech-cell">
                          <span className="req-tech-name" title={sr.technician_email || ''}>
                            {sr.technician_name}
                          </span>
                        </div>
                      ) : (
                        <span className="tech-unassigned-badge">Unassigned</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="td-req-status">
                      <StatusPill status={sr.status} />
                    </td>

                    {/* Priority & Impact/Urgency Meta */}
                    <td className="td-req-priority">
                      <div className="req-priority-cell">
                        <PriorityPill priority={sr.priority} />
                        <span
                          className="priority-matrix-meta"
                          title={`Business Impact: ${sr.impact || 'Medium'} | Operational Urgency: ${sr.urgency || 'Medium'}`}
                        >
                          {sr.impact || 'Medium'} &bull; {sr.urgency || 'Medium'}
                        </span>
                      </div>
                    </td>

                    {/* Due Date */}
                    <td className="td-req-due">
                      <div
                        className={`due-date-cell ${
                          !sr.due_date ? 'due-date-cell--empty' : ''
                        }`}
                      >
                        {sr.due_date && <CalendarIcon className="w-3.5 h-3.5 text-muted" />}
                        <span>{formatDisplayDateTime(sr.due_date)}</span>
                      </div>
                    </td>

                    {/* Timeline / Overdue */}
                    <td className="td-req-overdue">
                      <OverduePill isOverdue={sr.is_overdue} dueDate={sr.due_date} />
                    </td>

                    {/* Actions */}
                    <td className="td-req-actions text-right">
                      <div className="action-buttons-group">
                        <button
                          type="button"
                          className="action-btn action-btn--history"
                          onClick={() => handleOpenHistoryModal(sr)}
                          title={`View audit history for ticket #${sr.id}`}
                          aria-label={`View history for ticket #${sr.id}`}
                        >
                          <HistoryIcon />
                          <span className="action-btn__text">History</span>
                        </button>

                        <button
                          type="button"
                          className="action-btn action-btn--edit"
                          onClick={() => handleOpenEditModal(sr)}
                          title={`Edit ticket #${sr.id}`}
                          aria-label={`Edit ticket #${sr.id}`}
                        >
                          <EditIcon />
                          <span className="action-btn__text">Edit</span>
                        </button>

                        <button
                          type="button"
                          className="action-btn action-btn--delete"
                          onClick={() => handleOpenDeleteModal(sr)}
                          title={`Delete ticket #${sr.id}`}
                          aria-label={`Delete ticket #${sr.id}`}
                        >
                          <TrashIcon />
                          <span className="action-btn__text">Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {/* Empty State */}
              {!loading && requests.length === 0 && (
                <tr>
                  <td colSpan="8" className="empty-table-cell">
                    <div className="empty-state">
                      <div className="empty-state__icon">
                        <RequestsIcon className="w-8 h-8" />
                      </div>
                      <h4 className="empty-state__title">
                        {hasActiveFilters
                          ? 'No matching service requests'
                          : 'No service requests created yet'}
                      </h4>
                      <p className="empty-state__text">
                        {hasActiveFilters
                          ? 'No service tickets match your current search and filter criteria. Try adjusting or clearing your filters.'
                          : 'Create your first service ticket to begin tracking support cases, assignments, and resolution deadlines.'}
                      </p>
                      {hasActiveFilters ? (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={handleClearAllFilters}
                        >
                          Clear All Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={handleOpenCreateModal}
                        >
                          <PlusIcon />
                          <span>Create First Ticket</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="table-pagination">
          <div className="pagination-info">
            Showing <span className="font-semibold">{startEntry}</span> to{' '}
            <span className="font-semibold">{endEntry}</span> of{' '}
            <span className="font-semibold">{pagination.total}</span> tickets
          </div>

          <div className="pagination-controls">
            {/* Rows Per Page */}
            <div className="limit-selector">
              <label htmlFor="req-pagination-limit" className="limit-label">
                Rows per page:
              </label>
              <select
                id="req-pagination-limit"
                className="limit-select"
                value={pagination.limit}
                onChange={handleLimitChange}
                disabled={loading || pagination.total === 0}
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>

            {/* Prev & Next */}
            <div className="page-nav-group">
              <button
                type="button"
                className="pagination-btn"
                onClick={() => handlePageChange(pagination.page - 1)}
                disabled={pagination.page <= 1 || loading}
                aria-label="Previous page"
              >
                <ChevronLeftIcon />
                <span>Prev</span>
              </button>

              <span className="page-indicator">
                Page <span className="font-semibold">{pagination.page}</span> of{' '}
                <span className="font-semibold">{pagination.totalPages || 1}</span>
              </span>

              <button
                type="button"
                className="pagination-btn"
                onClick={() => handlePageChange(pagination.page + 1)}
                disabled={pagination.page >= pagination.totalPages || loading}
                aria-label="Next page"
              >
                <span>Next</span>
                <ChevronRightIcon />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <ServiceRequestModal
          key={selectedTicket?.id || 'new'}
          isOpen={isModalOpen}
          ticket={selectedTicket}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <DeleteRequestConfirmModal
          key={ticketToDelete?.id || 'del'}
          isOpen={isDeleteModalOpen}
          ticket={ticketToDelete}
          onClose={() => setIsDeleteModalOpen(false)}
          onSuccess={handleDeleteSuccess}
        />
      )}

      {/* Audit History Modal */}
      {isHistoryModalOpen && (
        <ServiceHistoryModal
          key={historyTicket?.id || 'hist'}
          isOpen={isHistoryModalOpen}
          ticket={historyTicket}
          onClose={() => setIsHistoryModalOpen(false)}
        />
      )}
    </div>
  );
}
