import React, { useState, useEffect } from 'react';
import {
  CloseIcon,
  ClockIcon,
  CalendarIcon,
  AlertTriangleIcon,
  ArrowRightIcon,
  RequestsIcon,
} from '../common/Icons';
import { fetchServiceRequestHistory } from '../../services/api';

function formatHistoryDateTime(isoString) {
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

function StatusBadge({ status }) {
  if (!status) return null;
  const normalized = status.toLowerCase().replace(/\s+/g, '-');
  return (
    <span className={`status-pill status-pill--${normalized}`}>
      <span className="status-dot" />
      <span>{status}</span>
    </span>
  );
}

export default function ServiceHistoryModal({ isOpen, ticket, onClose }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;
    async function loadHistory() {
      if (!ticket?.id) return;
      try {
        const data = await fetchServiceRequestHistory(ticket.id);
        if (!ignore) {
          setHistory(data);
          setError(null);
        }
      } catch (err) {
        if (!ignore) {
          setError(err.message || 'Failed to load ticket audit history.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadHistory();
    return () => {
      ignore = true;
    };
  }, [ticket?.id]);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !ticket) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} aria-modal="true" role="dialog">
      <div
        className="modal-dialog history-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <div className="modal-header__title-group">
            <h2 className="modal-title">
              Request Audit History <span className="req-id-badge">#{ticket.id}</span>
            </h2>
            <p className="modal-subtitle">
              Chronological log of status transitions and activity notes for{' '}
              <strong>"{ticket.title}"</strong> &bull; Priority:{' '}
              <span className="font-semibold">{ticket.priority}</span>{' '}
              ({ticket.impact || 'Medium'} &times; {ticket.urgency || 'Medium'}) &bull; Assigned:{' '}
              <span className="font-semibold">{ticket.technician_name || 'Unassigned'}</span>
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </div>

        {/* Body */}
        <div className="modal-body">
          {loading && (
            <div className="history-empty">
              <ClockIcon className="w-8 h-8 text-muted spin-animation mx-auto" />
              <p className="mt-2 text-sm text-muted">Retrieving audit timeline from server...</p>
            </div>
          )}

          {error && (
            <div className="dashboard-alert dashboard-alert--error" role="alert">
              <div className="dashboard-alert__icon">
                <AlertTriangleIcon />
              </div>
              <div className="dashboard-alert__body">
                <h4 className="dashboard-alert__title">Failed to load history</h4>
                <p className="dashboard-alert__message">{error}</p>
              </div>
            </div>
          )}

          {!loading && !error && history.length === 0 && (
            <div className="history-empty">
              <RequestsIcon className="w-8 h-8 text-muted mx-auto" />
              <h4 className="font-semibold text-main mt-2">No History Logged</h4>
              <p className="text-sm text-muted mt-1">
                There are no audit records recorded yet for this service ticket.
              </p>
            </div>
          )}

          {!loading && !error && history.length > 0 && (
            <div className="timeline-container">
              {history.map((item) => {
                const isCreation = item.previous_status === null;
                return (
                  <div key={item.id} className="timeline-item">
                    <div
                      className={`timeline-marker ${
                        isCreation ? 'timeline-marker--first' : ''
                      }`}
                    >
                      <ClockIcon className="w-3.5 h-3.5" />
                    </div>

                    <div className="timeline-content">
                      <div className="timeline-content__header">
                        <div className="status-transition-tag">
                          {isCreation ? (
                            <>
                              <span className="text-muted text-xs font-medium">Initial:</span>
                              <StatusBadge status={item.new_status} />
                            </>
                          ) : (
                            <>
                              <StatusBadge status={item.previous_status} />
                              <ArrowRightIcon className="w-3.5 h-3.5 text-muted" />
                              <StatusBadge status={item.new_status} />
                            </>
                          )}
                        </div>

                        <span className="timeline-time" title={item.changed_at}>
                          <CalendarIcon className="w-3 h-3 text-muted" />
                          <span>{formatHistoryDateTime(item.changed_at)}</span>
                        </span>
                      </div>

                      <p className="timeline-note">
                        {item.activity_note || (isCreation ? 'Ticket created' : 'Status updated')}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
