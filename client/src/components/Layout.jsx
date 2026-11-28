import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const LINKS = [
  ['/dashboard', 'Dashboard', '▦'],
  ['/expenses', 'Expenses', '☰'],
  ['/expenses/new', 'Add Expense', '+'],
  ['/categories', 'Categories & Budgets', '◉'],
  ['/reports', 'Reports', '▤'],
  ['/settings', 'Settings', '⚙'],
];

/** App shell: sidebar on desktop, top bar + slide-out menu on phones. */
export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <header className="topbar">
        <button
          type="button"
          className="menu-btn"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          aria-controls="sidebar"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
        <span className="brand">MoneyLeak Finder</span>
      </header>

      <aside id="sidebar" className={`sidebar ${menuOpen ? 'open' : ''}`}>
        <div className="brand brand-lg">
          <span className="logo" aria-hidden="true">💧</span> MoneyLeak <br />
          Finder
        </div>
        <nav aria-label="Main">
          {LINKS.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end={to === '/expenses'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">
                {icon}
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="who" title={user?.email}>
            <strong>{user?.name}</strong>
            <span>{user?.email}</span>
          </div>
          <button type="button" className="btn btn-ghost btn-block" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </aside>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}

      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
