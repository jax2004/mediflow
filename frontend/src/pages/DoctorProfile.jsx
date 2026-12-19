import { useEffect, useState } from 'react';
import api, { errMsg } from '../api/api.js';
import { useAuth } from '../context/AuthContext';
import { drName } from '../utils/helpers.js';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MODES = ['online', 'offline'];

const emptyForm = {
  specialization: '',
  qualification: '',
  experienceYears: '',
  about: '',
  fees: '',
  consultationModes: ['offline'],
  clinicName: '',
  clinicAddress: '',
  clinicCity: '',
  slotDurationMins: '15',
registrationNumber: '',
  councilName: '',
  availability: [],
};

// doctor object from the API -> form values (all inputs use strings)
const toForm = (d) => ({
  specialization: d.specialization || '',
  qualification: d.qualification || '',
  experienceYears: String(d.experienceYears ?? 0),
  about: d.about || '',
  fees: String(d.fees ?? ''),
  consultationModes: d.consultationModes?.length ? d.consultationModes : ['offline'],
  clinicName: d.clinic?.name || '',
  clinicAddress: d.clinic?.address || '',
  clinicCity: d.clinic?.city || '',
  slotDurationMins: String(d.slotDurationMins ?? 15),
  registrationNumber: d.registrationNumber || '',
  councilName: d.councilName || '',
  availability: (d.availability || []).map((a) => ({
    day: a.day,
    startTime: a.startTime,
    endTime: a.endTime,
  })),
});

// returns an error message, or '' if the form is fine
const validate = (f) => {
  if (!f.specialization.trim()) return 'Specialization is required.';

  const fees = Number(f.fees);
  if (!f.fees.trim() || !Number.isInteger(fees) || fees < 1) {
    return 'Fees must be a whole number, at least 1 rupee.';
  }

  if (f.experienceYears.trim()) {
    const exp = Number(f.experienceYears);
    if (!Number.isInteger(exp) || exp < 0) {
      return 'Experience must be a whole number, 0 or more.';
    }
  }

  if (f.consultationModes.length === 0) return 'Choose at least one consultation mode.';

  const slot = Number(f.slotDurationMins);
  if (!f.slotDurationMins.trim() || !Number.isInteger(slot) || slot < 5) {
    return 'Slot duration must be a whole number, at least 5 minutes.';
  }

  for (const row of f.availability) {
    if (!row.startTime || !row.endTime) return 'Fill start and end time for every schedule row.';
    if (row.startTime >= row.endTime) {
      return `${row.day}: start time must be before end time.`;
    }
  }
  return '';
};

const toPayload = (f) => ({
  specialization: f.specialization.trim(),
  qualification: f.qualification.trim(),
  experienceYears: f.experienceYears.trim() ? Number(f.experienceYears) : 0,
  about: f.about.trim(),
  fees: Number(f.fees),
  consultationModes: f.consultationModes,
  clinic: {
    name: f.clinicName.trim(),
    address: f.clinicAddress.trim(),
    city: f.clinicCity.trim(),
  },
  slotDurationMins: Number(f.slotDurationMins),
  registrationNumber: f.registrationNumber.trim(),
  councilName: f.councilName.trim(),
  availability: f.availability,
});

export default function DoctorProfile() {
  const { user } = useAuth();
  const [doc, setDoc] = useState(null); // null = no profile yet
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  // load my profile (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    api
      .get('/doctors/me')
      .then((res) => {
        if (cancelled) return;
        setDoc(res.data);
        setForm(toForm(res.data));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.response?.status === 404) {
          setDoc(null);
          setForm(emptyForm);
        } else {
          setLoadError(errMsg(err));
        }
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const toggleMode = (mode) =>
    setForm((f) => ({
      ...f,
      consultationModes: f.consultationModes.includes(mode)
        ? f.consultationModes.filter((m) => m !== mode)
        : [...f.consultationModes, mode],
    }));

  const updateRow = (i, patch) =>
    setForm((f) => ({
      ...f,
      availability: f.availability.map((r, idx) => (idx === i ? { ...r, ...patch } : r)),
    }));

  const addRow = () =>
    setForm((f) => ({
      ...f,
      availability: [...f.availability, { day: 'Mon', startTime: '09:00', endTime: '13:00' }],
    }));

  const removeRow = (i) =>
    setForm((f) => ({ ...f, availability: f.availability.filter((_, idx) => idx !== i) }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNotice('');
    const problem = validate(form);
    if (problem) {
      setFormError(problem);
      return;
    }

    setFormError('');
    setSaving(true);
    const creating = !doc;
    const wasRejected = doc?.verificationStatus === 'rejected';
    try {
      const res = creating
        ? await api.post('/doctors/me', toPayload(form))
        : await api.put('/doctors/me', toPayload(form));
      setDoc(res.data);
      setForm(toForm(res.data));
      if (creating) {
        setNotice('Profile created. Patients can see it after admin approval.');
      } else if (wasRejected) {
        setNotice('Profile updated and sent for review again.');
      } else {
        setNotice('Profile updated.');
      }
      window.scrollTo(0, 0);
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="muted center">Loading...</p>;
  if (loadError) return <p className="error">{loadError}</p>;

  const status = doc?.verificationStatus;

  return (
    <div>
      <h2>My profile</h2>
      <p className="muted" style={{ marginTop: 0 }}>{drName(user.name)}</p>

      {notice && <p className="success" style={{ marginBottom: 12 }}>{notice}</p>}

      {!doc && (
        <div className="status-box pending">
          <strong>Create your doctor profile</strong>
          <p>
            Fill the form below. After you save, an admin will review it. Patients can find and
            book you only after approval.
          </p>
        </div>
      )}

      {status === 'pending' && (
        <div className="status-box pending">
          <span className="badge pending">pending</span>
          <p>Your profile is waiting for admin approval. Patients cannot see it yet.</p>
        </div>
      )}
      {status === 'approved' && (
        <div className="status-box approved">
          <span className="badge approved">approved</span>
          <p>Your profile is approved and visible to patients.</p>
        </div>
      )}
      {status === 'rejected' && (
        <div className="status-box rejected">
          <span className="badge rejected">rejected</span>
          <p>
            {doc.rejectionReason
              ? `Reason: ${doc.rejectionReason}`
              : 'Your profile was not approved.'}
          </p>
          <p>Update your details and save. It will be sent for review again.</p>
        </div>
      )}

      <form className="card pf" onSubmit={handleSubmit}>
        <h3 style={{ marginTop: 0 }}>Basic details</h3>
        <div className="pf-grid">
          <div>
            <label htmlFor="pf-spec">Specialization *</label>
            <input
              id="pf-spec"
              type="text"
              placeholder="e.g. Cardiologist"
              value={form.specialization}
              onChange={(e) => setField('specialization', e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pf-qual">Qualification</label>
            <input
              id="pf-qual"
              type="text"
              placeholder="e.g. MBBS, MD"
              value={form.qualification}
              onChange={(e) => setField('qualification', e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pf-exp">Experience (years)</label>
            <input
              id="pf-exp"
              type="number"
              min="0"
              value={form.experienceYears}
              onChange={(e) => setField('experienceYears', e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pf-fees">Fees (₹) *</label>
            <input
              id="pf-fees"
              type="number"
              min="1"
              value={form.fees}
              onChange={(e) => setField('fees', e.target.value)}
            />
          </div>
        </div>

        <label htmlFor="pf-about">About</label>
        <textarea
          id="pf-about"
          rows={3}
          placeholder="A short introduction for patients"
          value={form.about}
          onChange={(e) => setField('about', e.target.value)}
        />
        <h3>Registration</h3>
        <div className="pf-grid">
          <div>
            <label htmlFor="pf-reg">Medical registration number</label>
            <input
              id="pf-reg"
              type="text"
              maxLength={30}
              value={form.registrationNumber}
              onChange={(e) => setField('registrationNumber', e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pf-council">Medical council name</label>
            <input
              id="pf-council"
              type="text"
              maxLength={100}
              placeholder="e.g. West Bengal Medical Council"
              value={form.councilName}
              onChange={(e) => setField('councilName', e.target.value)}
            />
          </div>
        </div>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          The admin checks this number on the official NMC register before approval.
        </p>
        <h3>Consultation</h3>
        <label>Modes *</label>
        <div className="checks">
          {MODES.map((m) => (
            <label key={m} className="check">
              <input
                type="checkbox"
                checked={form.consultationModes.includes(m)}
                onChange={() => toggleMode(m)}
              />
              <span style={{ textTransform: 'capitalize' }}>{m}</span>
            </label>
          ))}
        </div>

        <div className="pf-grid">
          <div>
            <label htmlFor="pf-clinic">Clinic name</label>
            <input
              id="pf-clinic"
              type="text"
              value={form.clinicName}
              onChange={(e) => setField('clinicName', e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="pf-city">Clinic city</label>
            <input
              id="pf-city"
              type="text"
              value={form.clinicCity}
              onChange={(e) => setField('clinicCity', e.target.value)}
            />
          </div>
        </div>
        <label htmlFor="pf-addr">Clinic address</label>
        <input
          id="pf-addr"
          type="text"
          value={form.clinicAddress}
          onChange={(e) => setField('clinicAddress', e.target.value)}
        />
        <p className="muted" style={{ margin: '6px 0 0' }}>
          Clinic city is used when patients search by city.
        </p>

        <h3>Weekly schedule</h3>
        <div className="pf-grid">
          <div>
            <label htmlFor="pf-slot">Slot duration (minutes) *</label>
            <input
              id="pf-slot"
              type="number"
              min="5"
              value={form.slotDurationMins}
              onChange={(e) => setField('slotDurationMins', e.target.value)}
            />
          </div>
        </div>

        {form.availability.length === 0 && (
          <p className="muted">
            No schedule yet. Without a schedule, patients cannot book any slot.
          </p>
        )}

        {form.availability.map((row, i) => (
          <div key={i} className="avail-row">
            <select
              aria-label="Day"
              value={row.day}
              onChange={(e) => updateRow(i, { day: e.target.value })}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="time"
              aria-label="Start time"
              value={row.startTime}
              onChange={(e) => updateRow(i, { startTime: e.target.value })}
            />
            <input
              type="time"
              aria-label="End time"
              value={row.endTime}
              onChange={(e) => updateRow(i, { endTime: e.target.value })}
            />
            <button type="button" className="btn btn-outline" onClick={() => removeRow(i)}>
              Remove
            </button>
          </div>
        ))}

        <button type="button" className="btn btn-outline" onClick={addRow}>
          + Add time range
        </button>

        {formError && <p className="error" style={{ marginTop: 16 }}>{formError}</p>}

        <div style={{ marginTop: 20 }}>
          <button className="btn" type="submit" disabled={saving}>
            {saving ? 'Saving...' : doc ? 'Save changes' : 'Create profile'}
          </button>
        </div>
      </form>
    </div>
  );
}