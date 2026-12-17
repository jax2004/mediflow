import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { addDays, doctorName, prettyDate, scheduleSummary, todayIST } from '../utils/helpers.js';

const MAX_ADVANCE_DAYS = 30; // same as backend

export default function DoctorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const minDate = todayIST();
  const maxDate = addDays(minDate, MAX_ADVANCE_DAYS);

  const [doctor, setDoctor] = useState(null);
  const [docLoading, setDocLoading] = useState(true);
  const [docError, setDocError] = useState('');

  const [date, setDate] = useState(minDate);
  const [slotData, setSlotData] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState('');

  const [slot, setSlot] = useState(null);
  const [mode, setMode] = useState('');
  const [notice, setNotice] = useState('');

  // load doctor
  useEffect(() => {
    let cancelled = false;
    setDocLoading(true);
    setDocError('');
    api
      .get(`/doctors/${id}`)
      .then((res) => {
        if (cancelled) return;
        setDoctor(res.data);
        setMode(res.data.consultationModes?.[0] || '');
      })
      .catch((err) => !cancelled && setDocError(errMsg(err)))
      .finally(() => !cancelled && setDocLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id]);

  // load slots whenever date changes
  useEffect(() => {
    let cancelled = false;
    setSlot(null);
    setNotice('');
    setSlotsLoading(true);
    setSlotsError('');
    setSlotData(null);
    api
      .get(`/doctors/${id}/slots`, { params: { date } })
      .then((res) => !cancelled && setSlotData(res.data))
      .catch((err) => !cancelled && setSlotsError(errMsg(err)))
      .finally(() => !cancelled && setSlotsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, date]);

  const onDateChange = (e) => {
    if (e.target.value) setDate(e.target.value); // ignore cleared input
  };

  // go to the booking page (it locks the slot and takes payment)
  const onContinue = () => {
    if (!user) return navigate('/login');
    navigate('/book', {
      state: {
        doctorId: id,
        doctorLabel: doctorName(doctor),
        fees: doctor.fees,
        date,
        slot,
        mode,
      },
    });
  };

  if (docLoading) return <div className="container"><p className="muted center">Loading...</p></div>;
  if (docError) {
    return (
      <div className="container">
        <p className="error">{docError}</p>
        <Link to="/doctors">← Back to doctors</Link>
      </div>
    );
  }

  const name = doctorName(doctor);
  const initial = name.replace(/^dr\.?\s*/i, '').charAt(0).toUpperCase() || 'D';
  const clinic = doctor.clinic || {};
  const canBook = !user || user.role === 'patient';

  return (
    <div className="container">
      <Link to="/doctors">← Back to doctors</Link>

      <div className="detail-grid" style={{ marginTop: 12 }}>
        {/* doctor info */}
        <div className="card">
          <div className="doc-head">
            <div className="avatar">{initial}</div>
            <div>
              <p className="doc-name">{name}</p>
              <p className="doc-spec">{doctor.specialization}</p>
            </div>
          </div>
          {doctor.qualification && <p className="muted">{doctor.qualification}</p>}
          <p className="muted">{doctor.experienceYears} yrs experience</p>
          {doctor.about && <p>{doctor.about}</p>}

          <div className="doc-meta">
            {doctor.consultationModes?.map((m) => (
              <span key={m} className="chip">{m}</span>
            ))}
          </div>
          <p className="doc-fee">₹{doctor.fees} per consultation</p>

          {(clinic.name || clinic.address || clinic.city) && (
            <p className="muted">
              {[clinic.name, clinic.address, clinic.city].filter(Boolean).join(', ')}
            </p>
          )}
          {doctor.availability?.length > 0 && (
            <p className="muted">Timing: {scheduleSummary(doctor.availability)}</p>
          )}
        </div>

        {/* slots */}
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Book a slot</h3>

          <label className="muted" htmlFor="slot-date">Choose date</label>
          <div>
            <input
              id="slot-date"
              className="date-input"
              type="date"
              value={date}
              min={minDate}
              max={maxDate}
              onChange={onDateChange}
            />
          </div>

          {slotsLoading && <p className="muted">Loading slots...</p>}
          {slotsError && <p className="error">{slotsError}</p>}

          {!slotsLoading && !slotsError && slotData && slotData.slots.length === 0 && (
            <p className="muted">
              No slots available on {prettyDate(date)}. Please choose another date.
            </p>
          )}

          {!slotsLoading && slotData && slotData.slots.length > 0 && (
            <>
              <p className="muted">
                {slotData.total} slot(s) on {prettyDate(date)} (IST, {slotData.slotDurationMins} min each)
              </p>
              <div className="slots-grid">
                {slotData.slots.map((s) => (
                  <button
                    key={s.startAt}
                    type="button"
                    className={`slot-btn ${slot?.startAt === s.startAt ? 'active' : ''}`}
                    onClick={() => {
                      setSlot(s);
                      setNotice('');
                    }}
                  >
                    {s.startTime}
                  </button>
                ))}
              </div>
            </>
          )}

          {slot && (
            <div className="summary">
              {doctor.consultationModes?.length > 1 && (
                <>
                  <div className="muted">Consultation mode</div>
                  <div className="mode-row">
                    {doctor.consultationModes.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={`slot-btn ${mode === m ? 'active' : ''}`}
                        onClick={() => setMode(m)}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p style={{ margin: '8px 0' }}>
                <strong>{prettyDate(date)}</strong>, {slot.startTime}-{slot.endTime} · {mode} · ₹{doctor.fees}
              </p>

              {canBook ? (
                <button className="btn" onClick={onContinue}>
                  {user ? 'Continue' : 'Login to book'}
                </button>
              ) : (
                <p className="muted">Only patient accounts can book appointments.</p>
              )}
              {notice && <p className="success">{notice}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}