import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/api';

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'patient' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setRole = (role) => setForm({ ...form, role });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = { ...form };
      if (!body.phone) delete body.phone; // phone is optional
      await register(body);
      navigate('/dashboard');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form auth-card" onSubmit={handleSubmit}>
      <div className="auth-logo">M</div>
      <h2 className="auth-title">Create your account</h2>
      <p className="auth-sub">Join MediFlow as a patient or a doctor</p>
      {error && <p className="error">{error}</p>}

      <label>I am a</label>
      <div className="role-toggle">
        <button
          type="button"
          className={`role-btn${form.role === 'patient' ? ' active' : ''}`}
          onClick={() => setRole('patient')}
        >
          Patient
        </button>
        <button
          type="button"
          className={`role-btn${form.role === 'doctor' ? ' active' : ''}`}
          onClick={() => setRole('doctor')}
        >
          Doctor
        </button>
      </div>

      <label>Name</label>
      <input placeholder="Your full name" value={form.name} onChange={set('name')} required />
      <label>Email</label>
      <input
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={form.email}
        onChange={set('email')}
        required
      />
      <label>Phone (optional)</label>
      <input placeholder="Mobile number" value={form.phone} onChange={set('phone')} />
      <label>Password (min 6)</label>
      <input
        type="password"
        autoComplete="new-password"
        placeholder="At least 6 characters"
        value={form.password}
        onChange={set('password')}
        minLength={6}
        required
      />
      <button className="btn" disabled={busy}>{busy ? 'Please wait...' : 'Create account'}</button>
      <p className="muted auth-foot">Already have an account? <Link to="/login">Login</Link></p>
    </form>
  );
}