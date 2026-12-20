import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Feature cards shown on the landing page
const FEATURES = [
  { icon: '🔍', title: 'Find the right doctor', text: 'Search approved doctors by specialization, city, mode and fees.' },
  { icon: '💳', title: 'Secure online payment', text: 'Hold a slot for 5 minutes and confirm it with online payment.' },
  { icon: '📄', title: 'Digital prescription', text: 'Get your prescription online, download the PDF and open medicine links.' },
  { icon: '↩️', title: 'Clear refund policy', text: 'Full refund if the doctor cancels or you cancel 24 hours before.' },
];

const STEPS = [
  { title: 'Search', text: 'Pick a doctor that fits your need.' },
  { title: 'Book and pay', text: 'Choose a slot and pay online.' },
  { title: 'Consult', text: 'Visit the clinic or consult online.' },
  { title: 'Get prescription', text: 'View and download it anytime.' },
];

export default function Home() {
  const { user } = useAuth();

  return (
    <>
      <section className="landing-hero">
        <span className="hero-badge">Doctor appointment and patient care</span>
        <h1>MediFlow</h1>
        <p className="hero-tag">Book. Consult. Connect. Care.</p>
        <p className="hero-sub">
          Find approved doctors, book a slot, pay securely and get your
          prescription online, all in one place.
        </p>
        <div className="hero-actions">
          {user ? (
            <Link to="/dashboard" className="btn btn-lg">Go to dashboard</Link>
          ) : (
            <>
              <Link to="/doctors" className="btn btn-lg btn-cta">Browse doctors →</Link>
              <Link to="/login" className="btn btn-outline btn-lg">Login</Link>
              <Link to="/register" className="btn btn-outline btn-lg">Register</Link>
            </>
          )}
        </div>
      </section>

      <h2 className="section-title">Everything you need</h2>
      <div className="feature-grid">
        {FEATURES.map((f) => (
          <div className="feature-card" key={f.title}>
            <div className="feature-icon">{f.icon}</div>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </div>

      <h2 className="section-title">How it works</h2>
      <div className="steps-grid">
        {STEPS.map((s, i) => (
          <div className="step" key={s.title}>
            <div className="step-num">{i + 1}</div>
            <h3>{s.title}</h3>
            <p className="muted">{s.text}</p>
          </div>
        ))}
      </div>

      {!user && (
        <section className="cta-band">
          <h3>Are you a doctor?</h3>
          <p>Create an account, add your profile and get verified to start receiving patients.</p>
          <Link to="/register" className="btn btn-lg">Register as a doctor</Link>
        </section>
      )}
    </>
  );
}