import React, { useState, useEffect } from 'react';
import { AlertTriangleIcon, CloseIcon } from '../common/Icons';
import { deleteCustomer } from '../../services/api';

export default function DeleteConfirmModal({ isOpen, customer, onClose, onSuccess }) {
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

  if (!isOpen || !customer) return null;

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMessage(null);

    try {
      await deleteCustomer(customer.id);
      onSuccess(customer.id);
      onClose();
    } catch (err) {
      setErrorMessage(
        err.message || 'Cannot delete this customer due to existing database dependencies.'
      );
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
            <h2 className="modal-title">Delete Customer Profile</h2>
            <p className="modal-subtitle">Confirm removal of customer record</p>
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
          {errorMessage ? (
            <div className="delete-error-banner" role="alert">
              <div className="delete-error-banner__header">
                <strong>Deletion Blocked by Database</strong>
              </div>
              <p className="delete-error-banner__text">{errorMessage}</p>
              <div className="delete-error-banner__hint">
                Customers with existing or historical service tickets cannot be deleted to preserve audit trails.
              </div>
            </div>
          ) : (
            <p className="delete-confirm-text">
              Are you sure you want to permanently delete customer{' '}
              <strong className="delete-target-name">{customer.name}</strong> ({customer.organisation})?
              <br />
              <span className="delete-confirm-sub">
                This action cannot be undone. Customer records linked to active service requests will be rejected by the server.
              </span>
            </p>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={deleting}
          >
            {errorMessage ? 'Dismiss' : 'Cancel'}
          </button>
          {!errorMessage && (
            <button
              type="button"
              className="btn btn--danger"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
