import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

// Links shown to logged-out users
const LINKS = [
  { to: '/doctors', label: 'Doctors' },
  { to: '/login', label: 'Login' },
  { to: '/register', label: 'Register' },
];

export default function PublicNav() {
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef(null);
  // Position and size of the sliding pill
  const [pill, setPill] = useState(null);
  // false until the pill has a position once (so it does not fly in from the corner)
  const hasPos = useRef(false);

  // Close the mobile menu on page change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Measure the active link and move the pill to it
  const movePill = () => {
    const wrap = wrapRef.current;
    const active = wrap ? wrap.querySelector('a.pill-link.active') : null;

    // No active link (like Home), or menu is hidden: hide the pill
    if (!active || active.offsetWidth === 0) {
      hasPos.current = false;
      setPill((p) => (p ? { ...p, visible: false } : p));
      return;
    }
    setPill({
      x: active.offsetLeft,
      y: active.offsetTop,
      w: active.offsetWidth,
      h: active.offsetHeight,
      visible: true,
      animate: hasPos.current,
    });
    hasPos.current = true;
  };

  useLayoutEffect(() => {
    movePill();
  }, [location.pathname, menuOpen]);

  // Re-measure on resize and after the web font loads
  useEffect(() => {
    window.addEventListener('resize', movePill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);
    return () => window.removeEventListener('resize', movePill);
  }, []);

  const pillStyle = pill
    ? {
        transform: `translate(${pill.x}px, ${pill.y}px)`,
        width: pill.w,
        height: pill.h,
        opacity: pill.visible ? 1 : 0,
        transition: pill.animate ? undefined : 'none',
      }
    : { opacity: 0 };

  return (
    <nav className="nav">
      <Link to="/" className="brand">MediFlow</Link>
      <button
        type="button"
        className="nav-toggle"
        aria-label="Toggle menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {menuOpen ? '✕' : '☰'}
      </button>
      <div ref={wrapRef} className={`nav-links pill-nav-links${menuOpen ? ' open' : ''}`}>
        <div className="nav-pill" style={pillStyle} />
        {LINKS.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) => `pill-link${isActive ? ' active' : ''}`}
          >
            {l.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}