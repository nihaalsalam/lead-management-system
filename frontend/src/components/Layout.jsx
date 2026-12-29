import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getInitials } from '../utils/format';

export default function Layout({ children }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pageTitle = (() => {
    if (location.pathname === '/dashboard' || location.pathname === '/') return 'Dashboard';
    if (location.pathname === '/leads/new') return 'Add New Lead';
    if (location.pathname.endsWith('/edit')) return 'Edit Lead';
    if (location.pathname.startsWith('/leads/')) return 'Lead Details';
    if (location.pathname === '/leads') return 'Lead Management';
    return 'Adstra CRM';
  })();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <TrendingUp size={19} />
          </div>
          <div className="brand-text">
            <span className="brand-name">Adstra CRM</span>
            <span className="brand-sub">Lead Management</span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setSidebarOpen(false)}
            style={{ marginLeft: 'auto', display: sidebarOpen ? 'inline-flex' : 'none' }}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <div className="nav-section-label">Workspace</div>
          <NavLink
            to="/dashboard"
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </NavLink>
          <NavLink
            to="/leads"
            end
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setSidebarOpen(false)}
          >
            <Users size={18} />
            Leads
          </NavLink>
          {isAdmin && (
            <NavLink
              to="/leads/new"
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <PlusCircle size={18} />
              Add Lead
            </NavLink>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user-card">
            <div className="user-avatar">{getInitials(user?.full_name || user?.username)}</div>
            <div className="user-meta">
              <div className="user-name">{user?.full_name || user?.username}</div>
              <div className="user-role">{user?.role_display || 'Sales Executive'}</div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-full btn-sm" onClick={handleLogout}>
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>

          <div className="topbar-right">
            <span className={`role-pill ${isAdmin ? 'admin' : 'sales'}`}>
              {isAdmin ? <ShieldCheck size={13} /> : <UserCheck size={13} />}
              {user?.role_display || 'Sales Executive'}
            </span>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
