import { Link } from 'react-router-dom';
import { doctorName } from '../utils/helpers.js';

export default function DoctorCard({ doctor }) {
  const name = doctorName(doctor);
  const initial = name.replace(/^dr\.?\s*/i, '').charAt(0).toUpperCase() || 'D';
  const rating = doctor.rating?.count > 0 ? `★ ${doctor.rating.average.toFixed(1)} (${doctor.rating.count})` : 'New';

  return (
    <Link to={`/doctors/${doctor._id}`} className="doc-card">
      <div className="doc-head">
        <div className="avatar">{initial}</div>
        <div>
          <p className="doc-name">{name}</p>
          <p className="doc-spec">{doctor.specialization}</p>
        </div>
      </div>

      {doctor.qualification && <div className="muted">{doctor.qualification}</div>}
      <div className="muted">
        {doctor.experienceYears} yrs experience
        {doctor.clinic?.city ? ` · ${doctor.clinic.city}` : ''}
      </div>

      <div className="doc-meta">
        {doctor.consultationModes?.map((m) => (
          <span key={m} className="chip">{m}</span>
        ))}
        <span className="chip">{rating}</span>
      </div>

      <div className="doc-fee">₹{doctor.fees}</div>
    </Link>
  );
}