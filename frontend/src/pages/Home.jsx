import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ICON_PROPS = {
  width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none',
  stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round', strokeLinejoin: 'round',
};

const IconSearch = () => (
  <svg {...ICON_PROPS}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
const IconCard = () => (
  <svg {...ICON_PROPS}><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M7 14h4" /><path d="M7 10h10" /></svg>
);
const IconDoc = () => (
  <svg {...ICON_PROPS}><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /><path d="M10 13h6M10 17h6" /></svg>
);
const IconRefund = () => (
  <svg {...ICON_PROPS}><path d="M4 12a8 8 0 1 0 3-6.2" /><path d="M4 4v4h4" /></svg>
);

const FEATURES = [
  { Icon: IconSearch, title: 'Find the right doctor', text: 'Search approved doctors by specialization, city, mode and fees.' },
  { Icon: IconCard, title: 'Secure online payment', text: 'Hold a slot for 5 minutes and confirm it with online payment.' },
  { Icon: IconDoc, title: 'Digital prescription', text: 'Get your prescription online, download the PDF and open medicine links.' },
  { Icon: IconRefund, title: 'Clear refund policy', text: 'Full refund if the doctor cancels or you cancel 24 hours before.' },
];

const STEPS = [
  { title: 'Search', text: 'Pick a doctor that fits your need.' },
  { title: 'Book and pay', text: 'Choose a slot and pay online.' },
  { title: 'Consult', text: 'Visit the clinic or consult online.' },
  { title: 'Get prescription', text: 'View and download it anytime.' },
];

const SAMPLE_SLOTS = ['10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM'];

// Sample preview only (not real data). Shows how booking looks.
function SlotPreview() {
  const [selected, setSelected] = useState(1);
  const [secs, setSecs] = useState(292);

  useEffect(() => {
    const id = setInterval(() => setSecs((s) => (s <= 1 ? 300 : s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');

  return (
    <div className="lp-card" aria-label="Sample booking preview">
      <div className="lp-card-head">
        <div className="lp-card-avatar">T</div>
        <div>
          <div className="lp-card-name">Dr. Test Doctor</div>
          <div className="lp-card-spec">Cardiologist</div>
        </div>
      </div>
      <div className="lp-card-label">Pick a slot</div>
      <div className="lp-slots">
        {SAMPLE_SLOTS.map((t, i) => (
          <button
            type="button"
            key={t}
            className={'lp-slot' + (i === selected ? ' active' : '')}
            onClick={() => setSelected(i)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="lp-hold">
        <span>Slot held for you</span>
        <span>{mm}:{ss}</span>
      </div>
      <div className="lp-pay">Pay ₹700 and confirm</div>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();

  return (
    <div className={'landing ' + (user ? 'landing-in' : 'landing-out')}>
      <section className="lp-hero">
        <div className="lp-hero-inner">
          <div className="lp-hero-text">
            <span className="lp-pill">
              <i className="lp-dot" /> Doctor appointment and patient care
            </span>
            <h1>Book. Consult.<br />Connect. Care.</h1>
            <p>
              Find approved doctors, book a slot, pay securely and get your
              prescription online, all in one place.
            </p>
            <div className="lp-actions">
              {user ? (
                <Link to="/dashboard" className="lp-btn lp-btn-white">Go to dashboard</Link>
              ) : (
                <>
                  <Link to="/doctors" className="lp-btn lp-btn-white">Browse doctors</Link>
                  <Link to="/login" className="lp-btn lp-btn-line">Login</Link>
                  <Link to="/register" className="lp-btn lp-btn-line">Register</Link>
                </>
              )}
            </div>
          </div>
          <div className="lp-hero-visual">
            <SlotPreview />
          </div>
        </div>
        <svg className="lp-ecg" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 80 H560 L590 80 L620 20 L655 110 L680 60 L700 80 H960 L985 80 L1005 45 L1030 90 L1050 80 H1440" />
        </svg>
      </section>

      <h2 className="lp-title">Everything you need</h2>
      <p className="lp-subtitle">From finding a doctor to getting your prescription.</p>
      <div className="lp-features">
        {FEATURES.map(({ Icon, title, text }) => (
          <div className="lp-feature" key={title}>
            <div className="lp-feature-icon"><Icon /></div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        ))}
      </div>

      <h2 className="lp-title lp-title-gap">How it works</h2>
      <div className="lp-steps">
        {STEPS.map((s, i) => (
          <div className="lp-step" key={s.title}>
            <div className="lp-step-num">{i + 1}</div>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
          </div>
        ))}
      </div>

      {!user && (
        <section className="lp-band">
          <div>
            <h3>Are you a doctor?</h3>
            <p>Create an account, add your profile and get verified to start receiving patients.</p>
          </div>
          <Link to="/register" className="lp-btn lp-btn-white">Register as a doctor</Link>
        </section>
      )}

      <footer className="lp-footer">© 2026 MediFlow</footer>
    </div>
  );
}