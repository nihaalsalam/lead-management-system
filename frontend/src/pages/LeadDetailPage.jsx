import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Circle,
  Mail,
  Pencil,
  Phone,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { leadsApi, parseApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SourceBadge, STATUS_OPTIONS, StatusBadge } from '../components/Badges';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateViews';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatDate, formatDateTime } from '../utils/format';

export default function LeadDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('followups');

  const [statusUpdating, setStatusUpdating] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Follow-up form state
  const [note, setNote] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpError, setFollowUpError] = useState('');
  const [addingFollowUp, setAddingFollowUp] = useState(false);

  const loadLead = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await leadsApi.get(id);
      setLead(res.data);
    } catch (err) {
      setError(parseApiError(err, 'Lead not found or you do not have access to view it.').message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadLead();
  }, [loadLead]);

  const handleStatusChange = async (newStatus) => {
    if (!lead || lead.status === newStatus) return;
    setStatusUpdating(true);
    try {
      const res = await leadsApi.updateStatus(lead.id, newStatus);
      setLead(res.data);
      showToast(`Status updated to ${newStatus}`);
    } catch (err) {
      showToast(parseApiError(err, 'Could not update status.').message, 'error');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleAddFollowUp = async (e) => {
    e.preventDefault();
    setFollowUpError('');
    if (note.trim().length < 2) {
      setFollowUpError('Please enter a follow-up note (at least 2 characters).');
      return;
    }
    if (!followUpDate) {
      setFollowUpError('Please select a follow-up date.');
      return;
    }

    setAddingFollowUp(true);
    try {
      await leadsApi.addFollowUp(lead.id, { note: note.trim(), follow_up_date: followUpDate });
      setNote('');
      setFollowUpDate('');
      showToast('Follow-up added');
      await loadLead();
    } catch (err) {
      setFollowUpError(parseApiError(err, 'Failed to add follow-up note.').message);
    } finally {
      setAddingFollowUp(false);
    }
  };

  const handleToggleFollowUp = async (item) => {
    try {
      await leadsApi.updateFollowUp(item.id, { is_completed: !item.is_completed });
      showToast(item.is_completed ? 'Follow-up reopened' : 'Follow-up marked complete');
      await loadLead();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to update follow-up.').message, 'error');
    }
  };

  const handleDeleteFollowUp = async (itemId) => {
    try {
      await leadsApi.deleteFollowUp(itemId);
      showToast('Follow-up deleted');
      await loadLead();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to delete follow-up.').message, 'error');
    }
  };

  const handleDeleteLead = async () => {
    setDeleting(true);
    try {
      await leadsApi.remove(lead.id);
      showToast('Lead deleted successfully');
      navigate('/leads', { replace: true });
    } catch (err) {
      showToast(parseApiError(err, 'Failed to delete lead.').message, 'error');
      setDeleting(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading lead profile..." />;
  }

  if (error || !lead) {
    return (
      <div>
        <ErrorBanner message={error || 'Lead not found.'} onRetry={loadLead} />
        <Link to="/leads" className="btn btn-secondary">
          <ArrowLeft size={15} />
          Back to Leads
        </Link>
      </div>
    );
  }

  const overdueCount = (lead.follow_ups || []).filter((f) => f.is_overdue).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <Link
            to="/leads"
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
            Back to Leads
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h2>{lead.name}</h2>
            <StatusBadge status={lead.status} />
            {overdueCount > 0 && (
              <span className="badge badge-overdue">
                <AlertTriangle size={12} />
                {overdueCount} Overdue Follow-up{overdueCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="page-subtitle">Created {formatDateTime(lead.created_at)}</p>
        </div>

        <div className="header-actions">
          <select
            className={`inline-status-select ${lead.status.toLowerCase()}`}
            value={lead.status}
            disabled={statusUpdating}
            onChange={(e) => handleStatusChange(e.target.value)}
            style={{ paddingTop: 8, paddingBottom: 8, fontSize: 13 }}
            aria-label="Update lead status"
          >
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <Link to={`/leads/${lead.id}/edit`} className="btn btn-secondary">
            <Pencil size={15} />
            Edit
          </Link>
          {isAdmin && (
            <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={15} />
              Delete
            </button>
          )}
        </div>
      </div>

      <div className="detail-grid">
        {/* Left: Complete Lead Profile */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Lead Information</h3>
          </div>
          <div className="card-body">
            <div className="info-rows">
              <div className="info-row">
                <span className="info-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Mail size={14} /> Email
                </span>
                <a
                  href={`mailto:${lead.email}`}
                  className="info-value"
                  style={{ color: 'var(--primary)' }}
                >
                  {lead.email}
                </a>
              </div>
              <div className="info-row">
                <span className="info-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Phone size={14} /> Phone
                </span>
                <a href={`tel:${lead.phone}`} className="info-value">
                  {lead.phone}
                </a>
              </div>
              <div className="info-row">
                <span className="info-label">Source</span>
                <div className="info-value">
                  <SourceBadge source={lead.source} />
                </div>
              </div>
              <div className="info-row">
                <span className="info-label">Status</span>
                <div className="info-value">
                  <StatusBadge status={lead.status} />
                </div>
              </div>
              <div className="info-row">
                <span className="info-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <User size={14} /> Assigned To
                </span>
                <span className="info-value">
                  {lead.assigned_to_detail ? lead.assigned_to_detail.full_name : 'Unassigned'}
                </span>
              </div>
              <div className="info-row">
                <span className="info-label">Created By</span>
                <span className="info-value">{lead.created_by_name}</span>
              </div>
              <div className="info-row">
                <span className="info-label">Last Updated</span>
                <span className="info-value">{formatDateTime(lead.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Tabbed Follow-ups & Activity History */}
        <div className="card">
          <div className="tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'followups' ? 'active' : ''}`}
              onClick={() => setActiveTab('followups')}
            >
              <CalendarClock size={16} />
              Follow-ups ({lead.follow_ups?.length || 0})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
            >
              <Activity size={16} />
              Activity History ({lead.activities?.length || 0})
            </button>
          </div>

          <div className="card-body">
            {activeTab === 'followups' ? (
              <>
                <form
                  onSubmit={handleAddFollowUp}
                  style={{
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 10,
                    padding: 16,
                    marginBottom: 18,
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 10 }}>
                    Add Follow-up Note
                  </div>
                  {followUpError && (
                    <div className="alert alert-danger" style={{ padding: '9px 12px' }}>
                      <span>{followUpError}</span>
                    </div>
                  )}
                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <textarea
                      className="form-textarea"
                      style={{ minHeight: 70 }}
                      placeholder="Write call summary, next steps, or client questions..."
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <label htmlFor="followup-date" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)' }}>
                        Follow-up Date:
                      </label>
                      <input
                        id="followup-date"
                        type="date"
                        className="form-input"
                        style={{ width: 'auto' }}
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={addingFollowUp}>
                      <Plus size={14} />
                      {addingFollowUp ? 'Adding...' : 'Add Follow-up'}
                    </button>
                  </div>
                </form>

                {lead.follow_ups?.length > 0 ? (
                  <div className="followup-list">
                    {lead.follow_ups.map((item) => (
                      <div
                        key={item.id}
                        className={`followup-item ${
                          item.is_completed ? 'completed' : item.is_overdue ? 'overdue' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleFollowUp(item)}
                          className="btn-icon"
                          title={item.is_completed ? 'Mark as pending' : 'Mark as completed'}
                          style={{ marginTop: -2 }}
                        >
                          {item.is_completed ? (
                            <CheckCircle2 size={18} color="#059669" />
                          ) : (
                            <Circle size={18} color={item.is_overdue ? '#dc2626' : '#94a3b8'} />
                          )}
                        </button>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p className="followup-note">{item.note}</p>
                          <div className="followup-meta">
                            <span
                              className={`badge ${
                                item.is_completed
                                  ? 'badge-done'
                                  : item.is_overdue
                                  ? 'badge-overdue'
                                  : 'badge-upcoming'
                              }`}
                            >
                              {item.is_completed
                                ? 'Completed'
                                : item.is_overdue
                                ? 'Overdue'
                                : 'Scheduled'}{' '}
                              · {formatDate(item.follow_up_date)}
                            </span>
                            <span>Added by {item.created_by_name}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn-icon danger"
                          title="Delete follow-up"
                          onClick={() => handleDeleteFollowUp(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    icon={CalendarClock}
                    title="No follow-ups scheduled"
                    description="Add a note and target date above to track your next client touchpoint."
                  />
                )}
              </>
            ) : lead.activities?.length > 0 ? (
              <div className="timeline">
                {lead.activities.map((act) => (
                  <div className="timeline-item" key={act.id}>
                    <span className="timeline-dot" />
                    <div className="timeline-content">
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 7, fontSize: 13.5 }}>
                        {act.previous_status ? (
                          <>
                            <StatusBadge status={act.previous_status} />
                            <span style={{ color: 'var(--text-muted)' }}>→</span>
                            <StatusBadge status={act.new_status} />
                          </>
                        ) : (
                          <>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Created as</span>
                            <StatusBadge status={act.new_status} />
                          </>
                        )}
                      </div>
                      {act.note && (
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 5 }}>
                          {act.note}
                        </div>
                      )}
                      <div className="timeline-meta">
                        Changed by <strong>{act.changed_by_name}</strong> · {formatDateTime(act.changed_at)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Activity}
                title="No activity history"
                description="Every status change on this lead will be logged automatically."
              />
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Lead"
        message={`Are you sure you want to permanently delete "${lead.name}"? This action cannot be undone.`}
        confirmLabel="Delete Lead"
        loading={deleting}
        onConfirm={handleDeleteLead}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
