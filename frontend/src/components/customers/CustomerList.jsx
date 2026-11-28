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
  MailIcon,
  PhoneIcon,
  UserIcon,
} from '../common/Icons';
import CustomerModal from './CustomerModal';
import DeleteConfirmModal from './DeleteConfirmModal';
import { fetchCustomers } from '../../services/api';

export default function CustomerList() {
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  });

  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Modals state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState(null);

  // Toast feedback state
  const [toast, setToast] = useState(null);
  const toastTimeoutRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Fetch customers from backend
  useEffect(() => {
    let ignore = false;
    async function fetchCustomersData() {
      try {
        const response = await fetchCustomers({
          page: pagination.page,
          limit: pagination.limit,
          search: activeSearch,
        });
        if (!ignore) {
          setCustomers(response.data);
          setPagination(response.pagination);
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Failed to load customer records.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    fetchCustomersData();
    return () => {
      ignore = true;
    };
  }, [pagination.page, pagination.limit, activeSearch, refreshKey]);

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
  const handleOpenAddModal = () => {
    setSelectedCustomer(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (cust) => {
    setSelectedCustomer(cust);
    setIsModalOpen(true);
  };

  const handleModalSuccess = (customer, actionType) => {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
    showToast(
      actionType === 'created'
        ? `Customer "${customer.name}" created successfully.`
        : `Customer "${customer.name}" updated successfully.`
    );
  };

  // Delete handlers
  const handleOpenDeleteModal = (cust) => {
    setCustomerToDelete(cust);
    setIsDeleteModalOpen(true);
  };

  const handleDeleteSuccess = () => {
    setLoading(true);
    setRefreshKey((prev) => prev + 1);
    showToast('Customer record deleted successfully.');
  };

  // Calculate entry indices for pagination text
  const startEntry = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endEntry = Math.min(pagination.page * pagination.limit, pagination.total);

  // Real customer summary metrics
  const uniqueOrgsCount = new Set(customers.map((c) => c.organisation?.trim()).filter(Boolean)).size;
  const emailCount = customers.filter((c) => c.email && c.email.trim().length > 0).length;
  const phoneCount = customers.filter((c) => c.phone && c.phone.trim().length > 0).length;

  return (
    <div className="customers-view">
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

      {/* Customer Metrics Summary Bar */}
      <div className="module-summary-grid">
        <div className="module-summary-card">
          <div className="module-summary-card__icon module-summary-card__icon--blue">
            <UserIcon className="w-5 h-5" />
          </div>
          <div className="module-summary-card__content">
            <span className="module-summary-card__label">Total Client Accounts</span>
            <span className="module-summary-card__val">{pagination.total}</span>
            <span className="module-summary-card__sub">Registered in directory</span>
          </div>
        </div>

        <div className="module-summary-card">
          <div className="module-summary-card__icon module-summary-card__icon--teal">
            <BuildingIcon className="w-5 h-5" />
          </div>
          <div className="module-summary-card__content">
            <span className="module-summary-card__label">Organisations in View</span>
            <span className="module-summary-card__val">{uniqueOrgsCount}</span>
            <span className="module-summary-card__sub">Distinct client companies</span>
          </div>
        </div>

        <div className="module-summary-card">
          <div className="module-summary-card__icon module-summary-card__icon--emerald">
            <MailIcon className="w-5 h-5" />
          </div>
          <div className="module-summary-card__content">
            <span className="module-summary-card__label">Verified Email Contacts</span>
            <span className="module-summary-card__val">{emailCount}</span>
            <span className="module-summary-card__sub">Accounts with email records</span>
          </div>
        </div>

        <div className="module-summary-card">
          <div className="module-summary-card__icon module-summary-card__icon--amber">
            <PhoneIcon className="w-5 h-5" />
          </div>
          <div className="module-summary-card__content">
            <span className="module-summary-card__label">Direct Phone Directory</span>
            <span className="module-summary-card__val">{phoneCount}</span>
            <span className="module-summary-card__sub">Active phone reachability</span>
          </div>
        </div>
      </div>

      {/* View Header & Toolbar */}
      <div className="view-toolbar">
        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="search-form">
          <div className="search-input-wrapper">
            <span className="search-icon">
              <SearchIcon />
            </span>
            <input
              type="text"
              className="search-input"
              placeholder="Search by name, email, phone, or organisation..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              aria-label="Search customers"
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

        {/* Toolbar Actions */}
        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn--secondary btn--refresh"
            onClick={handleRefresh}
            disabled={loading}
            title="Refresh customer list"
          >
            <RefreshIcon className={loading ? 'spin-animation' : ''} />
            <span className="btn-label-desktop">Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn--primary"
            onClick={handleOpenAddModal}
          >
            <PlusIcon />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="dashboard-alert dashboard-alert--error" role="alert">
          <div className="dashboard-alert__icon">
            <AlertTriangleIcon />
          </div>
          <div className="dashboard-alert__body">
            <h3 className="dashboard-alert__title">Failed to load customer directory</h3>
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

      {/* Customers Table Container */}
      <div className="table-card">
        <div className="table-responsive">
          <table className="crm-table">
            <thead>
              <tr>
                <th scope="col" className="th-name">Customer Name</th>
                <th scope="col" className="th-org">Organisation</th>
                <th scope="col" className="th-email">Email</th>
                <th scope="col" className="th-phone">Phone</th>
                <th scope="col" className="th-actions text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* Loading Skeleton Rows */}
              {loading &&
                Array.from({ length: pagination.limit || 5 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} className="tr-skeleton">
                    <td>
                      <div className="skeleton skeleton--title" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" />
                    </td>
                    <td>
                      <div className="skeleton skeleton--text" />
                    </td>
                    <td className="text-right">
                      <div className="skeleton skeleton--actions" />
                    </td>
                  </tr>
                ))}

              {/* Data Rows */}
              {!loading && customers.length > 0 &&
                customers.map((cust) => {
                  const initial = cust.name ? cust.name.charAt(0).toUpperCase() : '?';
                  return (
                    <tr key={cust.id} className="customer-row">
                      {/* Name */}
                      <td className="td-name">
                        <div className="customer-cell">
                          <span className="customer-avatar" aria-hidden="true">
                            {initial}
                          </span>
                          <div className="customer-cell__meta">
                            <span className="customer-cell__name">{cust.name}</span>
                            {cust.address && (
                              <span className="customer-cell__address" title={cust.address}>
                                {cust.address}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Organisation */}
                      <td className="td-org">
                        <div className="org-badge">
                          <BuildingIcon className="w-3.5 h-3.5 text-muted" />
                          <span>{cust.organisation}</span>
                        </div>
                      </td>

                      {/* Email */}
                      <td className="td-email">
                        {cust.email ? (
                          <a href={`mailto:${cust.email}`} className="email-link">
                            <MailIcon className="w-3.5 h-3.5" />
                            <span>{cust.email}</span>
                          </a>
                        ) : (
                          <span className="empty-field-dash">—</span>
                        )}
                      </td>

                      {/* Phone */}
                      <td className="td-phone">
                        <div className="phone-cell">
                          <PhoneIcon className="w-3.5 h-3.5 text-muted" />
                          <span>{cust.phone}</span>
                        </div>
                      </td>

                      {/* Action Buttons */}
                      <td className="td-actions text-right">
                        <div className="action-buttons-group">
                          <button
                            type="button"
                            className="action-btn action-btn--edit"
                            onClick={() => handleOpenEditModal(cust)}
                            title={`Edit ${cust.name}`}
                            aria-label={`Edit ${cust.name}`}
                          >
                            <EditIcon />
                            <span className="action-btn__text">Edit</span>
                          </button>

                          <button
                            type="button"
                            className="action-btn action-btn--delete"
                            onClick={() => handleOpenDeleteModal(cust)}
                            title={`Delete ${cust.name}`}
                            aria-label={`Delete ${cust.name}`}
                          >
                            <TrashIcon />
                            <span className="action-btn__text">Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {/* Empty State */}
              {!loading && customers.length === 0 && (
                <tr>
                  <td colSpan="5" className="empty-table-cell">
                    <div className="empty-state">
                      <div className="empty-state__icon">
                        <UserIcon className="w-8 h-8" />
                      </div>
                      <h4 className="empty-state__title">
                        {activeSearch ? 'No matching customers found' : 'No customers registered yet'}
                      </h4>
                      <p className="empty-state__text">
                        {activeSearch
                          ? `We couldn't find any customers matching "${activeSearch}". Try checking your spelling or clear your search.`
                          : 'Get started by creating your first client account in the directory.'}
                      </p>
                      {activeSearch ? (
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          onClick={handleClearSearch}
                        >
                          Clear Search Filter
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={handleOpenAddModal}
                        >
                          <PlusIcon />
                          <span>Add First Customer</span>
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
            <span className="font-semibold">{pagination.total}</span> customers
          </div>

          <div className="pagination-controls">
            {/* Rows Per Page Selector */}
            <div className="limit-selector">
              <label htmlFor="pagination-limit" className="limit-label">
                Rows per page:
              </label>
              <select
                id="pagination-limit"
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

            {/* Previous & Next Buttons */}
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

      {/* Add / Edit Customer Modal */}
      {isModalOpen && (
        <CustomerModal
          key={selectedCustomer?.id || 'new'}
          isOpen={isModalOpen}
          customer={selectedCustomer}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <DeleteConfirmModal
          key={customerToDelete?.id || 'delete'}
          isOpen={isDeleteModalOpen}
          customer={customerToDelete}
          onClose={() => setIsDeleteModalOpen(false)}
          onSuccess={handleDeleteSuccess}
        />
      )}
    </div>
  );
}
