import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Mobile menu open/close state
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

  const isPatient = user?.role === 'patient';
  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin';
  return (
    <>
      <nav className="nav">
        <Link to="/" className="brand">MediFlow</Link>
        <button
          type="button"
          className="nav-toggle"
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
        <div className={`nav-links${menuOpen ? ' open' : ''}`}>
          {(!user || isPatient) && <Link to="/doctors">Doctors</Link>}
          {isPatient && <Link to="/appointments">My appointments</Link>}
          {isPatient && <Link to="/prescriptions">Prescriptions</Link>}
          {isDoctor && <Link to="/doctor/appointments">Appointments</Link>}
          {isDoctor && <Link to="/doctor/profile">My profile</Link>}
          {isAdmin && <Link to="/admin/doctors">Verify doctors</Link>}
          {user ? (
            <>
              <Link to="/dashboard">Dashboard</Link>
              <span className="muted">{user.name} ({user.role})</span>
              <button className="btn btn-outline" onClick={handleLogout}>Logout</button>
            </>
          ) : (
            <>
              <Link to="/login">Login</Link>
              <Link to="/register">Register</Link>
            </>
          )}
        </div>
      </nav>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}