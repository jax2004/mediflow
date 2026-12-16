import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  return (
    <div className="card">
      <h2>Welcome, {user.name}</h2>
      <p className="muted">Role: {user.role} | {user.email}</p>
    </div>
  );
}