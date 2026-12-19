import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  return (
    <div className="card">
      <h2>Welcome, {user.name}</h2>
      <p className="muted">Role: {user.role} | {user.email}</p>
      {user.role === 'patient' && (
        <p className="row">
          <Link className="btn" to="/doctors">Find a doctor</Link>
          <Link className="btn btn-outline" to="/appointments">My appointments</Link>
          <Link className="btn btn-outline" to="/prescriptions">My prescriptions</Link>
        </p>
      )}
      {user.role === 'doctor' && (
        <p className="row">
          <Link className="btn" to="/doctor/appointments">Appointments</Link>
          <Link className="btn btn-outline" to="/doctor/profile">My profile</Link>
        </p>
      )}
      {user.role === 'admin' && (
        <p className="row">
          <Link className="btn" to="/admin/doctors">Verify doctors</Link>
        </p>
      )}
    </div>
  );
}