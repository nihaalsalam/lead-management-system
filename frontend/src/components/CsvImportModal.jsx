import React, { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { leadsApi, parseApiError } from '../services/api';

export default function CsvImportModal({ open, onClose, onSuccess }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  if (!open) return null;

  const resetAndClose = () => {
    setFile(null);
    setError('');
    setReport(null);
    setDragging(false);
    onClose();
  };

  const handleFileSelect = (selected) => {
    setError('');
    setReport(null);
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith('.csv')) {
      setError('Please select a valid .csv file.');
      return;
    }
    setFile(selected);
  };

  const handleDownloadSample = () => {
    const sample =
      'name,email,phone,source,status,assigned_to\n' +
      'Riya Menon,riya.menon@example.com,+91 98450 12345,Website,New,\n' +
      'Arvind Nair,arvind.nair@example.com,+91 99887 66554,Referral,Contacted,\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'leads_sample_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a CSV file to import.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const res = await leadsApi.importCsv(file);
      setReport(res.data);
      if (res.data.created_count > 0 && onSuccess) {
        onSuccess(res.data);
      }
    } catch (err) {
      setError(parseApiError(err, 'Failed to import CSV file.').message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={resetAndClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileSpreadsheet size={18} color="#2563eb" />
            Import Leads from CSV
          </h3>
          <button type="button" className="btn-icon" onClick={resetAndClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && (
            <div className="alert alert-danger">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {!report ? (
            <>
              <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 13 }}>
                Upload a UTF-8 CSV file with required columns <strong>name, email, phone</strong> and optional columns{' '}
                <strong>source, status, assigned_to</strong> (username or email).
              </p>

              <div
                className={`dropzone ${dragging ? 'dragging' : ''}`}
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  handleFileSelect(e.dataTransfer.files?.[0]);
                }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: 'none' }}
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                />
                <Upload size={26} color="#2563eb" style={{ marginBottom: 8 }} />
                {file ? (
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{file.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      {(file.size / 1024).toFixed(1)} KB · Click to choose a different file
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                      Click to browse or drag &amp; drop a CSV file
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Maximum file size: 5 MB · Duplicate emails are automatically skipped
                    </div>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownloadSample}>
                  Download sample CSV template
                </button>
              </div>
            </>
          ) : (
            <div>
              <div className={`alert ${report.created_count > 0 ? 'alert-success' : 'alert-warning'}`}>
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>
                  Processed <strong>{report.total_processed}</strong> row(s):{' '}
                  <strong>{report.created_count}</strong> imported,{' '}
                  <strong>{report.failed_count}</strong> failed.
                </span>
              </div>

              <div className="import-summary-grid">
                <div className="import-stat ok">
                  <div className="num">{report.created_count}</div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Imported</div>
                </div>
                <div className="import-stat dup">
                  <div className="num">{report.duplicate_count}</div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Duplicates</div>
                </div>
                <div className="import-stat err">
                  <div className="num">{report.invalid_count}</div>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Invalid Rows</div>
                </div>
              </div>

              {report.errors?.length > 0 && (
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>
                    Row Error Details ({report.errors.length})
                  </div>
                  <div
                    className="table-scroll"
                    style={{ border: '1px solid var(--border)', borderRadius: 8, maxHeight: 220 }}
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Row</th>
                          <th>Email</th>
                          <th>Type</th>
                          <th>Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.errors.map((err, index) => (
                          <tr key={index}>
                            <td style={{ fontWeight: 600 }}>#{err.row}</td>
                            <td>{err.email}</td>
                            <td>
                              <span
                                className={`badge ${
                                  err.type === 'duplicate' ? 'badge-contacted' : 'badge-lost'
                                }`}
                              >
                                {err.type}
                              </span>
                            </td>
                            <td style={{ fontSize: 12.5 }}>{err.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {!report ? (
            <>
              <button type="button" className="btn btn-secondary" onClick={resetAndClose} disabled={uploading}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleUpload} disabled={uploading || !file}>
                {uploading ? 'Importing...' : 'Upload & Import'}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={resetAndClose}>
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
