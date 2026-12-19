import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { prettyDate } from '../utils/helpers.js';
import { dosageLabel, timingLabel, issuedOn, downloadPrescriptionPdf } from '../utils/prescription.js';

const DOSAGES = ['1-0-0', '0-1-0', '0-0-1', '1-1-0', '1-0-1', '0-1-1', '1-1-1'];
const TIMINGS = ['before_meal', 'after_meal'];
const MAX_ROWS = 10;

let rowCounter = 0;
const newRow = (m = {}) => ({
  key: ++rowCounter,
  name: m.name || '',
  dosage: m.dosage || '1-0-0',
  timing: m.timing || 'after_meal',
  durationDays: m.durationDays !== undefined ? String(m.durationDays) : '5',
  note: m.note || '',
});

// returns an error text or '' if all rows are valid
const validateRows = (rows) => {
  if (rows.length < 1) return 'Add at least one medicine.';
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const n = i + 1;
    const name = r.name.trim();
    if (name.length < 1 || name.length > 100) {
      return `Medicine ${n}: name must be 1 to 100 characters.`;
    }
    const days = Number(r.durationDays);
    if (r.durationDays === '' || !Number.isInteger(days) || days < 1 || days > 90) {
      return `Medicine ${n}: duration must be a whole number from 1 to 90 days.`;
    }
    if (r.note.trim().length > 200) {
      return `Medicine ${n}: note can be up to 200 characters.`;
    }
  }
  return '';
};

export default function DoctorPrescription() {
  const { appointmentId } = useParams();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [info, setInfo] = useState(null); // { appointment, patient }
  const [status, setStatus] = useState('none'); // none | draft | issued
  const [issuedAt, setIssuedAt] = useState(null);
  const [rows, setRows] = useState([newRow()]);
  const [dirty, setDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // load existing prescription (404 "No prescription yet" = empty form)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');

    api
      .get(`/prescriptions/appointment/${appointmentId}`)
      .then((res) => {
        if (cancelled) return;
        const { prescription, appointment, patient } = res.data;
        setInfo({ appointment, patient });
        setStatus(prescription.status);
        setIssuedAt(prescription.issuedAt || null);
        setRows(
          prescription.medicines.length ? prescription.medicines.map((m) => newRow(m)) : [newRow()]
        );
        setDirty(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.response?.status === 404 && err.response?.data?.message === 'No prescription yet') {
          setStatus('none');
          return;
        }
        setLoadError(errMsg(err));
      })
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [appointmentId]);

  const readOnly = status === 'issued';

  const updateRow = (key, field, value) => {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
    setDirty(true);
    setNotice('');
    setConfirmIssue(false);
  };

  const addRow = () => {
    if (rows.length >= MAX_ROWS) return;
    setRows((list) => [...list, newRow()]);
    setDirty(true);
    setConfirmIssue(false);
  };

  const removeRow = (key) => {
    if (rows.length <= 1) return;
    setRows((list) => list.filter((r) => r.key !== key));
    setDirty(true);
    setConfirmIssue(false);
  };

  const saveDraft = async () => {
    setError('');
    setNotice('');
    const problem = validateRows(rows);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      const medicines = rows.map((r) => ({
        name: r.name.trim(),
        dosage: r.dosage,
        timing: r.timing,
        durationDays: Number(r.durationDays),
        note: r.note.trim(),
      }));
      const res = await api.put(`/prescriptions/appointment/${appointmentId}`, { medicines });
      setStatus(res.data.prescription.status);
      setDirty(false);
      setNotice('Draft saved.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const issue = async () => {
    setError('');
    setNotice('');
    setIssuing(true);
    try {
      const res = await api.post(`/prescriptions/appointment/${appointmentId}/issue`);
      setStatus(res.data.prescription.status);
      setIssuedAt(res.data.prescription.issuedAt || null);
      setConfirmIssue(false);
      setNotice('Prescription issued. The patient can now see it.');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setIssuing(false);
    }
  };

  const downloadPdf = async () => {
    setError('');
    setPdfBusy(true);
    try {
      await downloadPrescriptionPdf(appointmentId, `prescription-${appointmentId}.pdf`, 'doctor');
    } catch (err) {
      setError(err.message);
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) return <p className="muted center">Loading...</p>;

  if (loadError) {
    return (
      <div className="card center">
        <p className="error">{loadError}</p>
        <Link className="btn" to="/doctor/appointments">Back to appointments</Link>
      </div>
    );
  }

  const appt = info?.appointment;
  const busy = saving || issuing;

  return (
    <div>
      <p style={{ margin: '0 0 8px' }}>
        <Link to="/doctor/appointments">← Back to appointments</Link>
      </p>

      <div className="appt-top">
        <h2 style={{ margin: 0 }}>Prescription</h2>
        <span className={`badge ${status === 'issued' ? 'completed' : status === 'draft' ? 'pending' : ''}`}>
          {status === 'none' ? 'not started' : status}
        </span>
      </div>

      {appt && (
        <p className="muted">
          Patient: <strong>{info.patient?.name || 'Patient'}</strong> · {prettyDate(appt.date)},{' '}
          {appt.startTime}-{appt.endTime} IST · {appt.mode}
        </p>
      )}
      {status === 'issued' && issuedAt && (
        <p className="muted">Issued on {issuedOn(issuedAt)}. It can no longer be edited.</p>
      )}

      <div className="card pf">
        {rows.map((r, i) => (
          <div key={r.key} className="rx-row">
            <div className="appt-top">
              <strong>Medicine {i + 1}</strong>
              {!readOnly && rows.length > 1 && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => removeRow(r.key)}
                  disabled={busy}
                >
                  Remove
                </button>
              )}
            </div>

            <label htmlFor={`name-${r.key}`}>Name *</label>
            <input
              id={`name-${r.key}`}
              type="text"
              maxLength={100}
              value={r.name}
              disabled={readOnly || busy}
              onChange={(e) => updateRow(r.key, 'name', e.target.value)}
            />

            <div className="pf-grid">
              <div>
                <label htmlFor={`dosage-${r.key}`}>Dosage (Morning-Afternoon-Night)</label>
                <select
                  id={`dosage-${r.key}`}
                  value={r.dosage}
                  disabled={readOnly || busy}
                  onChange={(e) => updateRow(r.key, 'dosage', e.target.value)}
                >
                  {DOSAGES.map((d) => (
                    <option key={d} value={d}>{dosageLabel(d)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`timing-${r.key}`}>Timing</label>
                <select
                  id={`timing-${r.key}`}
                  value={r.timing}
                  disabled={readOnly || busy}
                  onChange={(e) => updateRow(r.key, 'timing', e.target.value)}
                >
                  {TIMINGS.map((t) => (
                    <option key={t} value={t}>{timingLabel(t)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`days-${r.key}`}>Duration (days, 1-90)</label>
                <input
                  id={`days-${r.key}`}
                  type="number"
                  min="1"
                  max="90"
                  step="1"
                  value={r.durationDays}
                  disabled={readOnly || busy}
                  onChange={(e) => updateRow(r.key, 'durationDays', e.target.value)}
                />
              </div>
            </div>

            <label htmlFor={`note-${r.key}`}>Note (optional)</label>
            <input
              id={`note-${r.key}`}
              type="text"
              maxLength={200}
              value={r.note}
              disabled={readOnly || busy}
              onChange={(e) => updateRow(r.key, 'note', e.target.value)}
            />
          </div>
        ))}

        {!readOnly && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={addRow}
            disabled={busy || rows.length >= MAX_ROWS}
          >
            + Add medicine
          </button>
        )}
        {!readOnly && rows.length >= MAX_ROWS && (
          <p className="muted" style={{ margin: '8px 0 0' }}>
            You can add up to {MAX_ROWS} medicines.
          </p>
        )}
      </div>

      {error && <p className="error" style={{ marginBottom: 12 }}>{error}</p>}
      {notice && <p className="success" style={{ marginBottom: 12 }}>{notice}</p>}

      {!readOnly && (
        <div className="card">
          <div className="tabs" style={{ margin: 0 }}>
            <button className="btn btn-outline" onClick={saveDraft} disabled={busy}>
              {saving ? 'Saving...' : 'Save draft'}
            </button>
            {status === 'draft' && !confirmIssue && (
              <button
                className="btn"
                onClick={() => setConfirmIssue(true)}
                disabled={busy || dirty}
              >
                Issue prescription
              </button>
            )}
          </div>
          {status === 'draft' && dirty && (
            <p className="muted" style={{ margin: '10px 0 0' }}>
              Save the draft before issuing.
            </p>
          )}
          {status === 'none' && (
            <p className="muted" style={{ margin: '10px 0 0' }}>
              Save a draft first. You can issue it after that.
            </p>
          )}

          {confirmIssue && (
            <div className="cancel-box">
              <strong>Issue this prescription?</strong>
              <p className="muted" style={{ margin: '6px 0 8px' }}>
                The patient will be able to see it, and you will not be able to edit it again.
              </p>
              <div className="tabs" style={{ margin: 0 }}>
                <button className="btn" onClick={issue} disabled={issuing}>
                  {issuing ? 'Issuing...' : 'Yes, issue'}
                </button>
                <button
                  className="btn btn-outline"
                  onClick={() => setConfirmIssue(false)}
                  disabled={issuing}
                >
                  Not yet
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {readOnly && (
        <button className="btn" onClick={downloadPdf} disabled={pdfBusy}>
          {pdfBusy ? 'Preparing...' : 'Download PDF'}
        </button>
      )}
    </div>
  );
}