import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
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
        <div className="nav-links">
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