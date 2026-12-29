import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  TrendingUp,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseApiError } from '../services/api';

export default function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password) {
      setError('Please enter both your username/email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(parseApiError(err, 'Invalid username/email or password.').message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-visual">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 11,
              background: 'rgba(255,255,255,0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TrendingUp size={22} color="#fff" />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>Adstra CRM</div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.72)' }}>
              Lead Management Platform
            </div>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 2 }}>
          <h1>Turn every enquiry into a lasting client relationship.</h1>
          <p>
            Capture leads from every channel, assign ownership across your sales team, track every
            status change, and never miss a scheduled follow-up.
          </p>

          <div className="login-features">
            <div className="login-feature-item">
              <ShieldCheck size={18} color="#93c5fd" />
              Role-based access for Admins &amp; Sales Executives
            </div>
            <div className="login-feature-item">
              <BarChart3 size={18} color="#93c5fd" />
              Real-time pipeline analytics &amp; conversion tracking
            </div>
            <div className="login-feature-item">
              <CheckCircle2 size={18} color="#93c5fd" />
              CSV import/export, activity logs &amp; overdue alerts
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.6)', position: 'relative', zIndex: 2 }}>
          Built for Adstra Digital · Django REST Framework + React + PostgreSQL
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-card">
          <h2>Welcome back</h2>
          <p className="subtitle">Sign in with your username or email to access the CRM.</p>

          {error && (
            <div className="alert alert-danger" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="username" className="form-label">
                Username or Email
              </label>
              <div style={{ position: 'relative' }}>
                <User
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  id="username"
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: 36 }}
                  placeholder="e.g., admin@company.com"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="password" className="form-label">
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingLeft: 36, paddingRight: 40 }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: 4,
                    display: 'flex',
                  }}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={submitting}
              style={{ marginTop: 8, padding: '11px 16px' }}
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p style={{ margin: '22px 0 0', fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center' }}>
            Accounts are managed through Django Admin. Contact your administrator if you need access.
          </p>
        </div>
      </section>
    </div>
  );
}
