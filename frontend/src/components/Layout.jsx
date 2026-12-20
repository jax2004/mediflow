import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PublicNav from './PublicNav';
// Sidebar links for each role (emoji icon + label)
function getLinks(role) {
  if (role === 'patient') {
    return [
      { to: '/dashboard', label: 'Dashboard', icon: '🏠' },
      { to: '/doctors', label: 'Doctors', icon: '🔍' },
      { to: '/appointments', label: 'My appointments', icon: '📅' },
      { to: '/prescriptions', label: 'Prescriptions', icon: '📄' },
    ];
  }
  if (role === 'doctor') {
    return [
      { to: '/dashboard', label: 'Dashboard', icon: '🏠' },
      { to: '/doctor/appointments', label: 'Appointments', icon: '📅' },
      { to: '/doctor/profile', label: 'My profile', icon: '👤' },
    ];
  }
  if (role === 'admin') {
    return [
      { to: '/dashboard', label: 'Dashboard', icon: '🏠' },
      { to: '/admin/doctors', label: 'Verify doctors', icon: '✅' },
    ];
  }
  return [];
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Mobile menu open/close state (used by top bar and sidebar)
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the menu whenever the page changes
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    setMenuOpen(false);
    logout();
    navigate('/login');
  };

  // key = pathname, so the fade-in animation runs on every page change
  const content = (
    <main className="container page-fade" key={location.pathname}>
      <Outlet />
    </main>
  );

   // Logged out
  if (!user) {
    // Login and Register draw their own full-screen layout
    const isAuthPage = location.pathname === '/login' || location.pathname === '/register';
    if (isAuthPage) return <Outlet />;
    return (
      <>
        <PublicNav />
        {content}
      </>
    );
  }

  // Logged in: sidebar layout
  const links = getLinks(user.role);
  const initial = user.name ? user.name.charAt(0).toUpperCase() : '?';

  return (
    <div className="app-shell">
      {/* Top bar, visible on mobile only */}
      <header className="mobile-bar">
        <button
          type="button"
          className="nav-toggle"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
        <Link to="/" className="brand">MediFlow</Link>
      </header>

      {/* Dark backdrop behind the sidebar on mobile */}
      <div
        className={`side-backdrop${menuOpen ? ' open' : ''}`}
        onClick={() => setMenuOpen(false)}
      />

      <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
        <Link to="/" className="side-brand">
          <span className="side-logo">M</span>
          <span>MediFlow</span>
        </Link>

        <nav className="side-nav">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}
            >
              <span className="side-icon">{l.icon}</span>
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="side-user">
          <div className="side-user-row">
            <div className="side-avatar">{initial}</div>
            <div className="side-user-text">
              <div className="side-user-name">{user.name}</div>
              <div className="side-user-role">{user.role}</div>
            </div>
          </div>
          <button className="btn btn-outline side-logout" onClick={handleLogout}>Logout</button>
        </div>
      </aside>

      <div className="app-content">{content}</div>
    </div>
  );
}