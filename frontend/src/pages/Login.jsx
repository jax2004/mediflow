import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/api';
import AuthShell, { Icon } from '../components/AuthShell';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      headline="Good to see you again."
      sub="Pick up where you left off: appointments, prescriptions and reports."
    >
      <form className="auth-box" onSubmit={handleSubmit}>
        <h2 className="auth-h">Welcome back</h2>
        <p className="auth-p">Login to your MediFlow account</p>
        {error && <p className="error">{error}</p>}

        <label htmlFor="login-email">Email</label>
        <div className="field">
          <span className="field-icon"><Icon name="mail" /></span>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <label htmlFor="login-password">Password</label>
        <div className="field has-eye">
          <span className="field-icon"><Icon name="lock" /></span>
          <input
            id="login-password"
            type={showPw ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="button"
            className="field-eye"
            aria-label={showPw ? 'Hide password' : 'Show password'}
            onClick={() => setShowPw((s) => !s)}
          >
            <Icon name={showPw ? 'eyeOff' : 'eye'} />
          </button>
        </div>

        <button className="btn auth-submit" disabled={busy}>
          {busy ? 'Please wait...' : 'Login'}
        </button>
        <p className="auth-foot">
          New here? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </AuthShell>
  );
}