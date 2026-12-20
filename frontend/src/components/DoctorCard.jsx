import { Link } from 'react-router-dom';
import { doctorName } from '../utils/helpers.js';
import Icon from './Icons.jsx';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export default function DoctorCard({ doctor }) {
  const name = doctorName(doctor);
  const initial = name.replace(/^dr\.?\s*/i, '').charAt(0).toUpperCase() || 'D';
  const badge =
    doctor.rating?.count > 0
      ? `★ ${doctor.rating.average.toFixed(1)} (${doctor.rating.count})`
      : 'New';
  const profileUrl = `/doctors/${doctor._id}`;

  return (
    <div className="dp-card">
      <div className="dp-card-head">
        <div className="dp-avatar">{initial}</div>
        <div>
          <p className="dp-name">{name}</p>
          <p className="dp-spec">{doctor.specialization}</p>
        </div>
        <span className="dp-badge">{badge}</span>
      </div>

      <div className="dp-rows">
        {doctor.qualification && (
          <div className="dp-row">
            <Icon name="cap" />
            <span>{doctor.qualification}</span>
          </div>
        )}
        <div className="dp-row">
          <Icon name="briefcase" />
          <span>{doctor.experienceYears ?? 0} yrs experience</span>
        </div>
        {doctor.clinic?.city && (
          <div className="dp-row">
            <Icon name="pin" />
            <span>{doctor.clinic.city}</span>
          </div>
        )}
      </div>

      <div className="dp-pills">
        {doctor.consultationModes?.map((m) => (
          <span key={m} className="dp-pill">{cap(m)}</span>
        ))}
      </div>

      <div className="dp-foot">
        <div className="dp-fee">
          <small>Consultation fee</small>
          <strong>₹{doctor.fees}</strong>
        </div>
        <div className="dp-actions">
          <Link to={profileUrl} className="dp-btn dp-btn-ghost dp-btn-sm">View profile</Link>
          <Link to={profileUrl} className="dp-btn dp-btn-sm">Book appointment</Link>
        </div>
      </div>
    </div>
  );
}