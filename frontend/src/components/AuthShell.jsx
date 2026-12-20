import { Link, NavLink } from 'react-router-dom';

// Small inline SVG icons (no extra package needed)
export function Icon({ name }) {
  const paths = {
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 7 9 6 9-6" />
      </>
    ),
    lock: (
      <>
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        <path d="M3 3l18 18" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    phone: (
      <>
        <rect x="7" y="2" width="10" height="20" rx="2" />
        <path d="M11 18h2" />
      </>
    ),
    steth: (
      <>
        <path d="M11 2v2" />
        <path d="M5 2v2" />
        <path d="M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1" />
        <path d="M8 15a6 6 0 0 0 12 0v-3" />
        <circle cx="20" cy="10" r="2" />
      </>
    ),
    check: <path d="M5 12l5 5 9-10" />,
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

const POINTS = [
  'Verified doctors across specialities',
  'Book a slot in minutes',
  'Your data is protected with secure login',
];

// Shared layout for Login and Register: brand panel on left, form on right
export default function AuthShell({ headline, sub, children }) {
  return (
    <div className="auth-split">
      <aside className="auth-left">
        <Link to="/" className="auth-brand">
          <span className="auth-brand-logo">M</span>
          <span>MediFlow</span>
        </Link>

        <svg className="auth-ecg" viewBox="0 0 600 120" aria-hidden="true">
          <path
            className="ecg-line"
            pathLength="1"
            d="M0 70 H210 L240 20 L275 105 L300 45 L318 70 H420 L445 45 L470 82 L485 70 H600"
          />
        </svg>

        <div className="auth-copy">
          <h1 className="auth-headline">{headline}</h1>
          <p className="auth-lead">{sub}</p>
          <ul className="auth-points">
            {POINTS.map((p) => (
              <li key={p}>
                <span className="auth-tick"><Icon name="check" /></span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <p className="auth-copyright">© 2026 MediFlow</p>
      </aside>

      <section className="auth-right">
        <nav className="auth-nav">
          <NavLink to="/doctors">Doctors</NavLink>
          <NavLink to="/login">Login</NavLink>
          <NavLink to="/register">Register</NavLink>
        </nav>
        {children}
      </section>
    </div>
  );
}