import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <div className="hero">
      <h1>MediFlow</h1>
      <p className="muted">Book. Consult. Connect. Care.</p>
      <div className="row center-row">
        <Link to="/login" className="btn">Login</Link>
        <Link to="/register" className="btn btn-outline">Register</Link>
      </div>
    </div>
  );
}