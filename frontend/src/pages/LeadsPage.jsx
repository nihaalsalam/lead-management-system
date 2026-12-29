import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { dashboardApi, leadsApi, parseApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SOURCE_OPTIONS, SourceBadge, STATUS_OPTIONS } from '../components/Badges';
import { EmptyState, ErrorBanner, LoadingState } from '../components/StateViews';
import ConfirmDialog from '../components/ConfirmDialog';
import CsvImportModal from '../components/CsvImportModal';
import { formatDate } from '../utils/format';

export default function LeadsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [leadsData, setLeadsData] = useState({ results: [], count: 0, page: 1, total_pages: 1, page_size: 10 });
  const [statusCounts, setStatusCounts] = useState({ New: 0, Contacted: 0, Converted: 0, Lost: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters synchronized cleanly with query params
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [sourceFilter, setSourceFilter] = useState(searchParams.get('source') || '');
  const [overdueOnly, setOverdueOnly] = useState(searchParams.get('overdue') === 'true');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [updatingStatusId, setUpdatingStatusId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Debounce search typing to avoid hammering the API
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Keep URL query params updated
  useEffect(() => {
    const next = {};
    if (search) next.search = search;
    if (statusFilter) next.status = statusFilter;
    if (sourceFilter) next.source = sourceFilter;
    if (overdueOnly) next.overdue = 'true';
    if (page > 1) next.page = String(page);
    setSearchParams(next, { replace: true });
  }, [search, statusFilter, sourceFilter, overdueOnly, page, setSearchParams]);

  const fetchCounts = useCallback(async () => {
    try {
      const res = await dashboardApi.stats();
      setStatusCounts(res.data.status_counts || { New: 0, Contacted: 0, Converted: 0, Lost: 0 });
    } catch {
      // Non-blocking summary counts
    }
  }, []);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, page_size: 10 };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (sourceFilter) params.source = sourceFilter;
      if (overdueOnly) params.overdue = 'true';

      const res = await leadsApi.list(params);
      setLeadsData(res.data);
    } catch (err) {
      setError(parseApiError(err, 'Failed to load leads.').message);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, sourceFilter, overdueOnly]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  const handleStatusChange = async (lead, newStatus) => {
    if (lead.status === newStatus) return;
    setUpdatingStatusId(lead.id);
    try {
      await leadsApi.updateStatus(lead.id, newStatus);
      setLeadsData((prev) => ({
        ...prev,
        results: prev.results.map((item) =>
          item.id === lead.id ? { ...item, status: newStatus } : item
        ),
      }));
      showToast(`${lead.name} moved to ${newStatus}`);
      fetchCounts();
    } catch (err) {
      showToast(parseApiError(err, 'Could not update lead status.').message, 'error');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await leadsApi.remove(deleteTarget.id);
      showToast(`Deleted lead "${deleteTarget.name}"`);
      setDeleteTarget(null);
      if (leadsData.results.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        fetchLeads();
      }
      fetchCounts();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to delete lead.').message, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (sourceFilter) params.source = sourceFilter;
      if (overdueOnly) params.overdue = 'true';

      const res = await leadsApi.exportCsv(params);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const disposition = res.headers?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^"]+)"?/);
      link.download = match ? match[1] : 'leads_export.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('CSV exported successfully with active filters');
    } catch (err) {
      showToast(parseApiError(err, 'Failed to export CSV.').message, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearch('');
    setStatusFilter('');
    setSourceFilter('');
    setOverdueOnly(false);
    setPage(1);
  };

  const hasActiveFilters = Boolean(search || statusFilter || sourceFilter || overdueOnly);

  const pageNumbers = [];
  for (let i = 1; i <= (leadsData.total_pages || 1); i += 1) {
    if (
      i === 1 ||
      i === leadsData.total_pages ||
      Math.abs(i - leadsData.page) <= 1
    ) {
      pageNumbers.push(i);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>Leads Pipeline</h2>
          <p className="page-subtitle">
            {isAdmin
              ? 'View, assign, filter, import, and export all client enquiries.'
              : 'Manage and follow up on leads assigned to you.'}
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv} disabled={exporting}>
            <Download size={15} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          {isAdmin && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
                <Upload size={15} />
                Import CSV
              </button>
              <Link to="/leads/new" className="btn btn-primary">
                <Plus size={16} />
                Add Lead
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Quick Status Filter Pills with Live Counts */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          type="button"
          className={`btn btn-sm ${!statusFilter ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
        >
          All Statuses ({Object.values(statusCounts).reduce((a, b) => a + b, 0)})
        </button>
        {STATUS_OPTIONS.map((st) => (
          <button
            key={st}
            type="button"
            className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setStatusFilter(statusFilter === st ? '' : st);
              setPage(1);
            }}
          >
            {st} ({statusCounts[st] ?? 0})
          </button>
        ))}
        <button
          type="button"
          className={`btn btn-sm ${overdueOnly ? 'btn-danger' : 'btn-secondary'}`}
          onClick={() => {
            setOverdueOnly((v) => !v);
            setPage(1);
          }}
        >
          <AlertTriangle size={13} />
          Overdue Only
        </button>
      </div>

      <ErrorBanner message={error} onRetry={fetchLeads} />

      <div className="card">
        {/* Search & Filter Toolbar */}
        <div className="filter-toolbar">
          <div className="search-box">
            <Search size={16} className="search-icon" />
            <input
              type="search"
              className="form-input"
              placeholder="Search leads by name or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <select
            className="form-select filter-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            className="form-select filter-select"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by source"
          >
            <option value="">All Sources</option>
            {SOURCE_OPTIONS.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleResetFilters}>
              <RotateCcw size={14} />
              Clear
            </button>
          )}
        </div>

        {/* Table Content */}
        {loading ? (
          <LoadingState message="Fetching leads..." />
        ) : leadsData.results.length === 0 ? (
          <EmptyState
            icon={Users}
            title={hasActiveFilters ? 'No matching leads found' : 'No leads yet'}
            description={
              hasActiveFilters
                ? 'Try adjusting your search query or clearing active filters.'
                : isAdmin
                ? 'Add your first lead or import a CSV file to get started.'
                : 'No leads have been assigned to you yet.'
            }
            action={
              hasActiveFilters ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetFilters}>
                  Clear Filters
                </button>
              ) : isAdmin ? (
                <Link to="/leads/new" className="btn btn-primary btn-sm">
                  <Plus size={14} />
                  Add Lead
                </Link>
              ) : null
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Source</th>
                    <th>Status</th>
                    <th>Assigned To</th>
                    <th>Created</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leadsData.results.map((lead) => (
                    <tr key={lead.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <Link to={`/leads/${lead.id}`} className="lead-name-link">
                            {lead.name}
                          </Link>
                          {lead.has_overdue_followup && (
                            <span className="badge badge-overdue" style={{ width: 'fit-content' }}>
                              <AlertTriangle size={11} />
                              Overdue Follow-up
                            </span>
                          )}
                        </div>
                      </td>
                      <td>{lead.email}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{lead.phone}</td>
                      <td>
                        <SourceBadge source={lead.source} />
                      </td>
                      <td>
                        <select
                          className={`inline-status-select ${lead.status.toLowerCase()}`}
                          value={lead.status}
                          disabled={updatingStatusId === lead.id}
                          onChange={(e) => handleStatusChange(lead, e.target.value)}
                          aria-label={`Change status for ${lead.name}`}
                        >
                          {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        {lead.assigned_to_detail ? (
                          <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                            {lead.assigned_to_detail.full_name}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Unassigned</span>
                        )}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{formatDate(lead.created_at)}</td>
                      <td>
                        <div className="actions-cell" style={{ justifyContent: 'flex-end' }}>
                          <Link to={`/leads/${lead.id}`} className="btn-icon primary" title="View Details">
                            <Eye size={16} />
                          </Link>
                          <Link to={`/leads/${lead.id}/edit`} className="btn-icon" title="Edit Lead">
                            <Pencil size={15} />
                          </Link>
                          {isAdmin && (
                            <button
                              type="button"
                              className="btn-icon danger"
                              title="Delete Lead"
                              onClick={() => setDeleteTarget(lead)}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="pagination-bar">
              <div className="pagination-info">
                Showing{' '}
                <strong>
                  {(leadsData.page - 1) * leadsData.page_size + 1}–
                  {Math.min(leadsData.page * leadsData.page_size, leadsData.count)}
                </strong>{' '}
                of <strong>{leadsData.count}</strong> lead{leadsData.count === 1 ? '' : 's'}
              </div>

              <div className="pagination-controls">
                <button
                  type="button"
                  className="page-btn"
                  disabled={!leadsData.previous}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={16} />
                </button>
                {pageNumbers.map((num, idx) => (
                  <React.Fragment key={num}>
                    {idx > 0 && pageNumbers[idx - 1] !== num - 1 && (
                      <span style={{ padding: '0 4px', color: 'var(--text-muted)' }}>…</span>
                    )}
                    <button
                      type="button"
                      className={`page-btn ${leadsData.page === num ? 'active' : ''}`}
                      onClick={() => setPage(num)}
                    >
                      {num}
                    </button>
                  </React.Fragment>
                ))}
                <button
                  type="button"
                  className="page-btn"
                  disabled={!leadsData.next}
                  onClick={() => setPage((p) => p + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Lead"
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.email})? All related activity history and follow-ups will also be removed.`
            : ''
        }
        confirmLabel="Delete Lead"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onSuccess={(report) => {
          showToast(`Imported ${report.created_count} lead(s) from CSV`);
          fetchLeads();
          fetchCounts();
        }}
      />
    </div>
  );
}
