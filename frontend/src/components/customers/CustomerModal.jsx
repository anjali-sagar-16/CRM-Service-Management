import React, { useState, useEffect } from 'react';
import { CloseIcon, UserIcon, MailIcon, PhoneIcon, BuildingIcon, MapPinIcon } from '../common/Icons';
import { createCustomer, updateCustomer } from '../../services/api';

const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}$/;

export default function CustomerModal({ isOpen, onClose, customer, onSuccess }) {
  const isEdit = Boolean(customer?.id);

  const [formData, setFormData] = useState(() => ({
    name: customer?.name || '',
    email: customer?.email || '',
    phone: customer?.phone || '',
    organisation: customer?.organisation || '',
    address: customer?.address || '',
  }));

  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  // Handle ESC key to close modal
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
    // Clear field-specific error as user types
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
    if (serverError) setServerError(null);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name || formData.name.trim().length === 0) {
      newErrors.name = 'Full name is required.';
    }

    if (!formData.phone || formData.phone.trim().length === 0) {
      newErrors.phone = 'Contact phone number is required.';
    }

    if (!formData.organisation || formData.organisation.trim().length === 0) {
      newErrors.organisation = 'Organisation name is required.';
    }

    if (formData.email && formData.email.trim().length > 0) {
      if (!EMAIL_REGEX.test(formData.email.trim())) {
        newErrors.email = 'Please enter a valid email address (e.g. user@domain.com).';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    setServerError(null);

    const payload = {
      name: formData.name.trim(),
      phone: formData.phone.trim(),
      organisation: formData.organisation.trim(),
      email: formData.email.trim().length > 0 ? formData.email.trim() : null,
      address: formData.address.trim().length > 0 ? formData.address.trim() : null,
    };

    try {
      let result;
      if (isEdit) {
        result = await updateCustomer(customer.id, payload);
      } else {
        result = await createCustomer(payload);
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
      } else if (err.statusCode === 409 || err.message?.toLowerCase().includes('already exists')) {
        setErrors({ email: err.message });
      } else {
        setServerError(err.message || 'An error occurred while saving the customer record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} aria-modal="true" role="dialog">
      <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <div className="modal-header__title-group">
            <h2 className="modal-title">{isEdit ? 'Edit Customer' : 'Add New Customer'}</h2>
            <p className="modal-subtitle">
              {isEdit
                ? 'Update customer contact profile and organization details.'
                : 'Enter customer organization and primary contact details.'}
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
              <span>{serverError}</span>
            </div>
          )}

          {/* Full Name (Required) */}
          <div className={`form-group ${errors.name ? 'form-group--error' : ''}`}>
            <label htmlFor="customer-name" className="form-label">
              Full Name <span className="required-star">*</span>
            </label>
            <div className="input-wrapper">
              <span className="input-icon">
                <UserIcon />
              </span>
              <input
                id="customer-name"
                name="name"
                type="text"
                className="form-input"
                placeholder="e.g. Jane Doe"
                value={formData.name}
                onChange={handleChange}
                disabled={submitting}
                autoFocus
              />
            </div>
            {errors.name && <span className="field-error-text">{errors.name}</span>}
          </div>

          {/* Organisation (Required) */}
          <div className={`form-group ${errors.organisation ? 'form-group--error' : ''}`}>
            <label htmlFor="customer-organisation" className="form-label">
              Organisation <span className="required-star">*</span>
            </label>
            <div className="input-wrapper">
              <span className="input-icon">
                <BuildingIcon />
              </span>
              <input
                id="customer-organisation"
                name="organisation"
                type="text"
                className="form-input"
                placeholder="e.g. Acme Corporation"
                value={formData.organisation}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>
            {errors.organisation && <span className="field-error-text">{errors.organisation}</span>}
          </div>

          {/* Two Column Row: Phone and Email */}
          <div className="form-row">
            {/* Phone (Required) */}
            <div className={`form-group ${errors.phone ? 'form-group--error' : ''}`}>
              <label htmlFor="customer-phone" className="form-label">
                Phone Number <span className="required-star">*</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon">
                  <PhoneIcon />
                </span>
                <input
                  id="customer-phone"
                  name="phone"
                  type="tel"
                  className="form-input"
                  placeholder="e.g. +1-555-0199"
                  value={formData.phone}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>
              {errors.phone && <span className="field-error-text">{errors.phone}</span>}
            </div>

            {/* Email (Optional) */}
            <div className={`form-group ${errors.email ? 'form-group--error' : ''}`}>
              <label htmlFor="customer-email" className="form-label">
                Email Address <span className="optional-tag">(Optional)</span>
              </label>
              <div className="input-wrapper">
                <span className="input-icon">
                  <MailIcon />
                </span>
                <input
                  id="customer-email"
                  name="email"
                  type="email"
                  className="form-input"
                  placeholder="e.g. contact@domain.com"
                  value={formData.email}
                  onChange={handleChange}
                  disabled={submitting}
                />
              </div>
              {errors.email && <span className="field-error-text">{errors.email}</span>}
            </div>
          </div>

          {/* Address (Optional) */}
          <div className="form-group">
            <label htmlFor="customer-address" className="form-label">
              Physical Address <span className="optional-tag">(Optional)</span>
            </label>
            <div className="input-wrapper input-wrapper--textarea">
              <span className="input-icon input-icon--textarea">
                <MapPinIcon />
              </span>
              <textarea
                id="customer-address"
                name="address"
                className="form-textarea"
                rows="2"
                placeholder="e.g. Suite 400, 100 Innovation Way, City, State"
                value={formData.address}
                onChange={handleChange}
                disabled={submitting}
              />
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={submitting}
            >
              {submitting ? (
                <span>Saving...</span>
              ) : isEdit ? (
                'Save Changes'
              ) : (
                'Create Customer'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
