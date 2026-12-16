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
    <form className="card form" onSubmit={handleSubmit}>
      <h2>Register</h2>
      {error && <p className="error">{error}</p>}
      <label>Name</label>
      <input value={form.name} onChange={set('name')} required />
      <label>Email</label>
      <input type="email" value={form.email} onChange={set('email')} required />
      <label>Phone (optional)</label>
      <input value={form.phone} onChange={set('phone')} />
      <label>Password (min 6)</label>
      <input type="password" value={form.password} onChange={set('password')} minLength={6} required />
      <label>I am a</label>
      <select value={form.role} onChange={set('role')}>
        <option value="patient">Patient</option>
        <option value="doctor">Doctor</option>
      </select>
      <button className="btn" disabled={busy}>{busy ? 'Please wait...' : 'Create account'}</button>
      <p className="muted">Already have an account? <Link to="/login">Login</Link></p>
    </form>
  );
}