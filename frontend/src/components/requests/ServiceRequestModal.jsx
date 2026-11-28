import React, { useState, useEffect } from 'react';
import {
  CloseIcon,
  RequestsIcon,
  UserIcon,
  CalendarIcon,
  AlertTriangleIcon,
} from '../common/Icons';
import {
  createServiceRequest,
  updateServiceRequest,
  fetchCustomers,
} from '../../services/api';

function isoToDateTimeLocal(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function ServiceRequestModal({ isOpen, ticket, onClose, onSuccess }) {
  const isEdit = Boolean(ticket?.id);

  const [formData, setFormData] = useState(() => ({
    customer_id: ticket?.customer_id ? String(ticket.customer_id) : '',
    title: ticket?.title || '',
    description: ticket?.description || '',
    status: ticket?.status || 'Pending',
    priority: ticket?.priority || 'Medium',
    due_date: isoToDateTimeLocal(ticket?.due_date),
    activity_note: '',
  }));

  const [customerOptions, setCustomerOptions] = useState([]);
  const [loadingCustomers, setLoadingCustomers] = useState(!isEdit);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  // Load real customer list for create dropdown
  useEffect(() => {
    let ignore = false;
    if (!isEdit) {
      async function loadCustomerOptions() {
        try {
          const res = await fetchCustomers({ limit: 100 });
          if (!ignore) {
            setCustomerOptions(res.data || []);
            // If none selected yet and we have customers, default to the first
            if (res.data && res.data.length > 0) {
              setFormData((prev) => (prev.customer_id ? prev : { ...prev, customer_id: String(res.data[0].id) }));
            }
          }
        } catch {
          if (!ignore) {
            setCustomerOptions([]);
          }
        } finally {
          if (!ignore) {
            setLoadingCustomers(false);
          }
        }
      }

      loadCustomerOptions();
    }
    return () => {
      ignore = true;
    };
  }, [isEdit]);

  // Handle ESC key to dismiss
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
    if (serverError) setServerError(null);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!isEdit && (!formData.customer_id || formData.customer_id === '')) {
      newErrors.customer_id = 'Please select a customer for this request.';
    }

    if (!formData.title || formData.title.trim().length === 0) {
      newErrors.title = 'Ticket title is required.';
    }

    if (!formData.description || formData.description.trim().length === 0) {
      newErrors.description = 'Ticket description is required.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    setServerError(null);

    const dueIso = formData.due_date && formData.due_date.trim() !== ''
      ? new Date(formData.due_date).toISOString()
      : null;

    try {
      let result;
      if (isEdit) {
        const payload = {
          title: formData.title.trim(),
          description: formData.description.trim(),
          status: formData.status,
          priority: formData.priority,
          due_date: dueIso,
        };
        if (formData.activity_note && formData.activity_note.trim().length > 0) {
          payload.activity_note = formData.activity_note.trim();
        }
        result = await updateServiceRequest(ticket.id, payload);
      } else {
        const payload = {
          customer_id: parseInt(formData.customer_id, 10),
          title: formData.title.trim(),
          description: formData.description.trim(),
          priority: formData.priority,
          status: formData.status,
          due_date: dueIso,
        };
        result = await createServiceRequest(payload);
      }

      onSuccess(result, isEdit ? 'updated' : 'created');
      onClose();
    } catch (err) {
      if (err.details && Array.isArray(err.details)) {
        const fieldErrors = {};
        err.details.forEach((item) => {
          if (item.field) fieldErrors[item.field] = item.message;
        });
        setErrors(fieldErrors);
      } else {
        setServerError(err.message || 'An error occurred while saving the service request.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-dialog modal-dialog--lg" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="modal-header__title-group">
            <h2 className="modal-title">
              {isEdit ? `Edit Service Request #${ticket.id}` : 'Create New Service Request'}
            </h2>
            <p className="modal-subtitle">
              {isEdit
                ? 'Update request priority, lifecycle status, description or target resolution deadline.'
                : 'Create and dispatch a new support ticket linked to a registered customer account.'}
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="modal-form" noValidate>
          {serverError && (
            <div className="form-error-banner" role="alert">
              <AlertTriangleIcon className="w-4 h-4 flex-shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Customer Selection: Read-only in Edit mode, Selector in Create mode */}
          {isEdit ? (
            <div className="form-group">
              <label className="form-label">Associated Customer</label>
              <div className="input-wrapper input-wrapper--readonly">
                <span className="input-icon">
                  <UserIcon />
                </span>
                <input
                  type="text"
                  className="form-input form-input--readonly"
                  value={`${ticket.customer_name || 'Customer'} (${ticket.customer_organisation || 'Org'})`}
                  disabled
                  readOnly
                />
              </div>
              <span className="text-xs text-muted mt-1">
                Customer association is immutable after ticket creation to preserve audit integrity.
              </span>
            </div>
          ) : (
            <div className={`form-group ${errors.customer_id ? 'form-group--error' : ''}`}>
              <label htmlFor="sr-customer-select" className="form-label">
                Client / Customer <span className="required-star">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon">
                  <UserIcon />
                </span>
                <select
                  id="sr-customer-select"
                  name="customer_id"
                  className="form-input form-select"
                  value={formData.customer_id}
                  onChange={handleChange}
                  disabled={submitting || loadingCustomers}
                >
                  {loadingCustomers ? (
                    <option value="">Loading customer directory...</option>
                  ) : customerOptions.length === 0 ? (
                    <option value="">No customers found — please register a customer first</option>
                  ) : (
                    customerOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.organisation} (#{c.id})
                      </option>
                    ))
                  )}
                </select>
              </div>
              {errors.customer_id && (
                <span className="field-error-text">{errors.customer_id}</span>
              )}
            </div>
          )}

          {/* Title (Required) */}
          <div className={`form-group ${errors.title ? 'form-group--error' : ''}`}>
            <label htmlFor="sr-title" className="form-label">
              Ticket Title <span className="required-star">*</span>
            </label>
            <div className="input-wrapper">
              <span className="input-icon">
                <RequestsIcon />
              </span>
              <input
                id="sr-title"
                name="title"
                type="text"
                className="form-input"
                placeholder="e.g. Database connectivity drop in primary region"
                value={formData.title}
                onChange={handleChange}
                disabled={submitting}
                autoFocus={!isEdit}
              />
            </div>
            {errors.title && <span className="field-error-text">{errors.title}</span>}
          </div>

          {/* Description (Required) */}
          <div className={`form-group ${errors.description ? 'form-group--error' : ''}`}>
            <label htmlFor="sr-description" className="form-label">
              Detailed Description <span className="required-star">*</span>
            </label>
            <div className="input-wrapper input-wrapper--textarea">
              <textarea
                id="sr-description"
                name="description"
                className="form-textarea"
                rows="3"
                placeholder="Provide comprehensive details regarding the issue, error logs, or user requirements..."
                value={formData.description}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>
            {errors.description && (
              <span className="field-error-text">{errors.description}</span>
            )}
          </div>

          {/* Two-Column Grid: Priority & Status / Due Date */}
          <div className="form-row">
            {/* Priority */}
            <div className={`form-group ${errors.priority ? 'form-group--error' : ''}`}>
              <label htmlFor="sr-priority" className="form-label">
                Priority Level
              </label>
              <div className="input-wrapper">
                <select
                  id="sr-priority"
                  name="priority"
                  className="form-input form-select"
                  value={formData.priority}
                  onChange={handleChange}
                  disabled={submitting}
                >
                  <option value="Low">Low</option>
                  <option value="Medium">Medium</option>
                  <option value="High">High</option>
                  <option value="Critical">Critical</option>
                </select>
              </div>
              {errors.priority && (
                <span className="field-error-text">{errors.priority}</span>
              )}
            </div>

            {/* Status (In edit mode selectable; in create mode default Pending) */}
            <div className={`form-group ${errors.status ? 'form-group--error' : ''}`}>
              <label htmlFor="sr-status" className="form-label">
                Ticket Status
              </label>
              <div className="input-wrapper">
                <select
                  id="sr-status"
                  name="status"
                  className="form-input form-select"
                  value={formData.status}
                  onChange={handleChange}
                  disabled={submitting}
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </select>
              </div>
              {errors.status && <span className="field-error-text">{errors.status}</span>}
            </div>
          </div>

          {/* Due Date (Optional) */}
          <div className={`form-group ${errors.due_date ? 'form-group--error' : ''}`}>
            <label htmlFor="sr-due-date" className="form-label">
              Target Resolution Due Date <span className="optional-tag">(Optional)</span>
            </label>
            <div className="input-wrapper">
              <span className="input-icon">
                <CalendarIcon />
              </span>
              <input
                id="sr-due-date"
                name="due_date"
                type="datetime-local"
                className="form-input"
                value={formData.due_date}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>
            {errors.due_date && <span className="field-error-text">{errors.due_date}</span>}
          </div>

          {/* Optional Activity Note on Status Change (Edit mode) */}
          {isEdit && (
            <div className="form-group">
              <label htmlFor="sr-activity-note" className="form-label">
                Audit Activity Note <span className="optional-tag">(Optional)</span>
              </label>
              <div className="input-wrapper">
                <input
                  id="sr-activity-note"
                  name="activity_note"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Completed initial triage; escalating to database engineers"
                  value={formData.activity_note}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>
              <span className="text-xs text-muted mt-1">
                If the ticket status is updated, this activity note will be recorded in the audit history.
              </span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={submitting}>
              {submitting ? (
                <span>Saving...</span>
              ) : isEdit ? (
                'Save Ticket Changes'
              ) : (
                'Create Ticket'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
