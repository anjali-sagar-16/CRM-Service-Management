import React, { useState, useEffect } from 'react';
import { AlertTriangleIcon, CloseIcon } from '../common/Icons';
import { deleteServiceRequest } from '../../services/api';

export default function DeleteRequestConfirmModal({ isOpen, ticket, onClose, onSuccess }) {
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  // Handle ESC key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen && !deleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, deleting, onClose]);

  if (!isOpen || !ticket) return null;

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMessage(null);

    try {
      await deleteServiceRequest(ticket.id);
      onSuccess(ticket.id);
      onClose();
    } catch (err) {
      setErrorMessage(err.message || 'Failed to delete service request.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-dialog modal-dialog--danger" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header__danger-icon">
            <AlertTriangleIcon />
          </div>
          <div className="modal-header__title-group">
            <h2 className="modal-title">Delete Service Request</h2>
            <p className="modal-subtitle">Confirm removal of service ticket #{ticket.id}</p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            disabled={deleting}
            aria-label="Close dialog"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="modal-body">
          {errorMessage && (
            <div className="delete-error-banner" role="alert">
              <div className="delete-error-banner__header">
                <strong>Deletion Failed</strong>
              </div>
              <p className="delete-error-banner__text">{errorMessage}</p>
            </div>
          )}

          <p className="delete-confirm-text">
            Are you sure you want to permanently delete service request{' '}
            <strong className="delete-target-name">"{ticket.title}"</strong> (Ticket #{ticket.id})?
            <br />
            <span className="delete-confirm-sub">
              This action cannot be undone. All associated service history records and audit timeline events will also be permanently deleted from the database.
            </span>
          </p>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={handleDelete}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Confirm Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
