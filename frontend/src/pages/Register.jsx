import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errMsg } from '../api/api';
import AuthShell, { Icon } from '../components/AuthShell';

// Only a visual hint. The backend rule is min 6 characters.
function passwordStrength(pw) {
  if (!pw) return { score: 0, label: '' };
  if (pw.length < 6) return { score: 1, label: 'Too short' };
  let score = 1;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return { score, label: ['', 'Weak', 'Fair', 'Good', 'Strong'][score] };
}

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'patient' });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const setRole = (role) => setForm({ ...form, role });
  const strength = passwordStrength(form.password);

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
    <AuthShell
      headline="See the right doctor, without the waiting room."
      sub="Create an account to book appointments and keep every visit in one place."
    >
      <form className="auth-box" onSubmit={handleSubmit}>
        <h2 className="auth-h">Create your account</h2>
        <p className="auth-p">Join MediFlow as a patient or a doctor</p>
        {error && <p className="error">{error}</p>}

        <div className="seg" role="group" aria-label="Account type">
          <button
            type="button"
            className={`seg-btn${form.role === 'patient' ? ' active' : ''}`}
            onClick={() => setRole('patient')}
          >
            <Icon name="user" /> Patient
          </button>
          <button
            type="button"
            className={`seg-btn${form.role === 'doctor' ? ' active' : ''}`}
            onClick={() => setRole('doctor')}
          >
            <Icon name="steth" /> Doctor
          </button>
        </div>

        <label htmlFor="reg-name">Name</label>
        <div className="field">
          <span className="field-icon"><Icon name="user" /></span>
          <input
            id="reg-name"
            placeholder="Your full name"
            value={form.name}
            onChange={set('name')}
            required
          />
        </div>

        <label htmlFor="reg-email">Email</label>
        <div className="field">
          <span className="field-icon"><Icon name="mail" /></span>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={set('email')}
            required
          />
        </div>

        <label htmlFor="reg-phone">Phone <span className="opt">(optional)</span></label>
        <div className="field">
          <span className="field-icon"><Icon name="phone" /></span>
          <input
            id="reg-phone"
            placeholder="Mobile number"
            value={form.phone}
            onChange={set('phone')}
          />
        </div>

        <label htmlFor="reg-password">Password</label>
        <div className="field has-eye">
          <span className="field-icon"><Icon name="lock" /></span>
          <input
            id="reg-password"
            type={showPw ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="At least 6 characters"
            value={form.password}
            onChange={set('password')}
            minLength={6}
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
        <div className={`strength s${strength.score}`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`strength-seg${i < strength.score ? ' on' : ''}`} />
          ))}
          <span className="strength-label">{strength.label}</span>
        </div>

        <button className="btn auth-submit" disabled={busy}>
          {busy ? 'Please wait...' : 'Create account'}
        </button>
        <p className="auth-foot">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </form>
    </AuthShell>
  );
}