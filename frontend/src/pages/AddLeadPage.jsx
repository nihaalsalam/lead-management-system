import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Save } from 'lucide-react';
import { leadsApi, parseApiError, usersApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SOURCE_OPTIONS, STATUS_OPTIONS } from '../components/Badges';
import { LoadingState } from '../components/StateViews';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s\-()]+$/;

export default function AddLeadPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    source: 'Website',
    status: 'New',
    assigned_to: '',
  });
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(isEditing);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');

  useEffect(() => {
    if (isAdmin) {
      usersApi
        .list()
        .then((res) => setUsers(res.data))
        .catch(() => setUsers([]));
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isEditing) return;
    setLoading(true);
    leadsApi
      .get(id)
      .then((res) => {
        const d = res.data;
        setForm({
          name: d.name || '',
          email: d.email || '',
          phone: d.phone || '',
          source: d.source || 'Website',
          status: d.status || 'New',
          assigned_to: d.assigned_to ? String(d.assigned_to) : '',
        });
      })
      .catch((err) => {
        setGeneralError(parseApiError(err, 'Could not load lead details.').message);
      })
      .finally(() => setLoading(false));
  }, [id, isEditing]);

  if (!isEditing && !isAdmin) {
    return (
      <div className="card">
        <div className="card-body">
          <div className="alert alert-danger" style={{ marginBottom: 16 }}>
            <AlertCircle size={17} />
            <span>Only Admin users can create new leads.</span>
          </div>
          <Link to="/leads" className="btn btn-secondary">
            <ArrowLeft size={15} />
            Back to Leads
          </Link>
        </div>
      </div>
    );
  }

  const validateClient = () => {
    const errors = {};
    if (form.name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters long.';
    }
    if (!form.email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_RE.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address (e.g., name@company.com).';
    }
    const phoneTrimmed = form.phone.trim();
    const digits = phoneTrimmed.replace(/\D/g, '');
    if (!phoneTrimmed) {
      errors.phone = 'Phone number is required.';
    } else if (!PHONE_RE.test(phoneTrimmed)) {
      errors.phone = 'Phone can only include digits, spaces, hyphens, parentheses, and a leading +.';
    } else if (digits.length < 7 || digits.length > 15) {
      errors.phone = 'Phone number must contain between 7 and 15 digits.';
    }
    return errors;
  };

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (generalError) setGeneralError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGeneralError('');

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      source: form.source,
      status: form.status,
    };

    if (isAdmin) {
      payload.assigned_to = form.assigned_to ? Number(form.assigned_to) : null;
    }

    setSubmitting(true);
    try {
      if (isEditing) {
        await leadsApi.update(id, payload);
        showToast('Lead updated successfully');
        navigate(`/leads/${id}`);
      } else {
        const res = await leadsApi.create(payload);
        showToast('New lead created successfully');
        navigate(`/leads/${res.data.id}`);
      }
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to save lead.');
      if (Object.keys(parsed.fields).length > 0) {
        setFieldErrors(parsed.fields);
      } else {
        setGeneralError(parsed.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading lead details..." />;
  }

  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-header">
        <div>
          <Link
            to={isEditing ? `/leads/${id}` : '/leads'}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              color: 'var(--text-muted)',
              fontWeight: 500,
              marginBottom: 8,
            }}
          >
            <ArrowLeft size={14} />
            {isEditing ? 'Back to Lead Details' : 'Back to Leads'}
          </Link>
          <h2>{isEditing ? 'Edit Lead' : 'Add New Lead'}</h2>
          <p className="page-subtitle">
            {isEditing
              ? 'Update contact information, pipeline status, or ownership.'
              : 'Enter the enquiry details below. Duplicate emails are automatically blocked.'}
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          {generalError && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{generalError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="name" className="form-label">
                Full Name <span className="required-star">*</span>
              </label>
              <input
                id="name"
                type="text"
                className={`form-input ${fieldErrors.name ? 'invalid' : ''}`}
                placeholder="e.g., Ananya Sharma"
                value={form.name}
                onChange={(e) => handleChange('name', e.target.value)}
              />
              {fieldErrors.name && <span className="form-error">{fieldErrors.name}</span>}
            </div>

            <div className="form-grid-2">
              <div className="form-group">
                <label htmlFor="email" className="form-label">
                  Email Address <span className="required-star">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  className={`form-input ${fieldErrors.email ? 'invalid' : ''}`}
                  placeholder="name@company.com"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                />
                {fieldErrors.email && <span className="form-error">{fieldErrors.email}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="phone" className="form-label">
                  Phone Number <span className="required-star">*</span>
                </label>
                <input
                  id="phone"
                  type="tel"
                  className={`form-input ${fieldErrors.phone ? 'invalid' : ''}`}
                  placeholder="+91 98450 12345"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                />
                {fieldErrors.phone ? (
                  <span className="form-error">{fieldErrors.phone}</span>
                ) : (
                  <span className="form-hint">7–15 digits. Spaces, hyphens, parentheses, and + allowed.</span>
                )}
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-group">
                <label htmlFor="source" className="form-label">
                  Lead Source <span className="required-star">*</span>
                </label>
                <select
                  id="source"
                  className={`form-select ${fieldErrors.source ? 'invalid' : ''}`}
                  value={form.source}
                  onChange={(e) => handleChange('source', e.target.value)}
                >
                  {SOURCE_OPTIONS.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
                {fieldErrors.source && <span className="form-error">{fieldErrors.source}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="status" className="form-label">
                  Lead Status <span className="required-star">*</span>
                </label>
                <select
                  id="status"
                  className={`form-select ${fieldErrors.status ? 'invalid' : ''}`}
                  value={form.status}
                  onChange={(e) => handleChange('status', e.target.value)}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {fieldErrors.status && <span className="form-error">{fieldErrors.status}</span>}
              </div>
            </div>

            {isAdmin && (
              <div className="form-group">
                <label htmlFor="assigned_to" className="form-label">
                  Assign Employee (Admin Only)
                </label>
                <select
                  id="assigned_to"
                  className={`form-select ${fieldErrors.assigned_to ? 'invalid' : ''}`}
                  value={form.assigned_to}
                  onChange={(e) => handleChange('assigned_to', e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name} ({u.role_display})
                    </option>
                  ))}
                </select>
                {fieldErrors.assigned_to && <span className="form-error">{fieldErrors.assigned_to}</span>}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                paddingTop: 14,
                borderTop: '1px solid var(--border)',
                marginTop: 8,
              }}
            >
              <Link to={isEditing ? `/leads/${id}` : '/leads'} className="btn btn-secondary">
                Cancel
              </Link>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Save size={15} />
                {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Lead'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
