import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { prettyDate } from '../utils/helpers.js';
import { dosageLabel, timingLabel, issuedOn, downloadPrescriptionPdf } from '../utils/prescription.js';

const DOSAGES = ['1-0-0', '0-1-0', '0-0-1', '1-1-0', '1-0-1', '0-1-1', '1-1-1'];
const TIMINGS = ['before_meal', 'after_meal'];
const URGENCIES = ['routine', 'urgent'];
const MAX_ROWS = 10;
const MAX_TESTS = 10;
const MAX_DIAGNOSIS = 500;
const MAX_ADVICE = 1000;
const MAX_FOLLOW_UP = 200;

// full-width style for textareas (works even without a global textarea style)
const areaStyle = { width: '100%', boxSizing: 'border-box', fontFamily: 'inherit' };

let rowCounter = 0;
const newRow = (m = {}) => ({
  key: ++rowCounter,
  name: m.name || '',
  dosage: m.dosage || '1-0-0',
  timing: m.timing || 'after_meal',
  durationDays: m.durationDays !== undefined ? String(m.durationDays) : '5',
  note: m.note || '',
});

const newTest = (t = {}) => ({
  key: ++rowCounter,
  name: t.name || '',
  instruction: t.instruction || '',
  urgency: t.urgency || 'routine',
});

// returns an error text or '' if everything is valid
const validateForm = (rows, tests, diagnosis, advice, followUp) => {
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
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const n = i + 1;
    const name = t.name.trim();
    if (name.length < 1 || name.length > 100) {
      return `Test ${n}: name must be 1 to 100 characters. Remove the row if you do not need it.`;
    }
    if (t.instruction.trim().length > 200) {
      return `Test ${n}: instruction can be up to 200 characters.`;
    }
  }
  if (diagnosis.trim().length > MAX_DIAGNOSIS) {
    return `Diagnosis can be up to ${MAX_DIAGNOSIS} characters.`;
  }
  if (advice.trim().length > MAX_ADVICE) {
    return `Advice can be up to ${MAX_ADVICE} characters.`;
  }
  if (followUp.trim().length > MAX_FOLLOW_UP) {
    return `Follow-up can be up to ${MAX_FOLLOW_UP} characters.`;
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
  const [tests, setTests] = useState([]);
  const [diagnosis, setDiagnosis] = useState('');
  const [advice, setAdvice] = useState('');
  const [followUp, setFollowUp] = useState('');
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
        setTests((prescription.tests || []).map((t) => newTest(t)));
        setDiagnosis(prescription.diagnosis || '');
        setAdvice(prescription.advice || '');
        setFollowUp(prescription.followUp || '');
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

  // any edit: mark as unsaved, clear messages, close the issue confirm box
  const touch = () => {
    setDirty(true);
    setNotice('');
    setConfirmIssue(false);
  };

  const updateRow = (key, field, value) => {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
    touch();
  };

  const addRow = () => {
    if (rows.length >= MAX_ROWS) return;
    setRows((list) => [...list, newRow()]);
    touch();
  };

  const removeRow = (key) => {
    if (rows.length <= 1) return;
    setRows((list) => list.filter((r) => r.key !== key));
    touch();
  };

  const updateTest = (key, field, value) => {
    setTests((list) => list.map((t) => (t.key === key ? { ...t, [field]: value } : t)));
    touch();
  };

  const addTest = () => {
    if (tests.length >= MAX_TESTS) return;
    setTests((list) => [...list, newTest()]);
    touch();
  };

  const removeTest = (key) => {
    setTests((list) => list.filter((t) => t.key !== key));
    touch();
  };

  const saveDraft = async () => {
    setError('');
    setNotice('');
    const problem = validateForm(rows, tests, diagnosis, advice, followUp);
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
      const testList = tests.map((t) => ({
        name: t.name.trim(),
        instruction: t.instruction.trim(),
        urgency: t.urgency,
      }));
      const res = await api.put(`/prescriptions/appointment/${appointmentId}`, {
        diagnosis: diagnosis.trim(),
        medicines,
        tests: testList,
        advice: advice.trim(),
        followUp: followUp.trim(),
      });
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

      {/* Diagnosis */}
      <div className="card pf">
        <label htmlFor="diagnosis">Diagnosis / clinical note (optional)</label>
        <textarea
          id="diagnosis"
          rows={3}
          maxLength={MAX_DIAGNOSIS}
          style={areaStyle}
          value={diagnosis}
          disabled={readOnly || busy}
          onChange={(e) => {
            setDiagnosis(e.target.value);
            touch();
          }}
        />
      </div>

      {/* Medicines */}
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

      {/* Tests */}
      <div className="card pf">
        <strong>Tests (optional)</strong>
        {tests.length === 0 && (
          <p className="muted" style={{ margin: '6px 0 10px' }}>
            {readOnly ? 'No tests advised.' : 'No tests added yet.'}
          </p>
        )}

        {tests.map((t, i) => (
          <div key={t.key} className="rx-row">
            <div className="appt-top">
              <strong>Test {i + 1}</strong>
              {!readOnly && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => removeTest(t.key)}
                  disabled={busy}
                >
                  Remove
                </button>
              )}
            </div>

            <label htmlFor={`tname-${t.key}`}>Test name *</label>
            <input
              id={`tname-${t.key}`}
              type="text"
              maxLength={100}
              value={t.name}
              disabled={readOnly || busy}
              onChange={(e) => updateTest(t.key, 'name', e.target.value)}
            />

            <div className="pf-grid">
              <div>
                <label htmlFor={`tinst-${t.key}`}>Instruction (e.g. fasting 8 hours)</label>
                <input
                  id={`tinst-${t.key}`}
                  type="text"
                  maxLength={200}
                  value={t.instruction}
                  disabled={readOnly || busy}
                  onChange={(e) => updateTest(t.key, 'instruction', e.target.value)}
                />
              </div>
              <div>
                <label htmlFor={`turg-${t.key}`}>Urgency</label>
                <select
                  id={`turg-${t.key}`}
                  value={t.urgency}
                  disabled={readOnly || busy}
                  onChange={(e) => updateTest(t.key, 'urgency', e.target.value)}
                >
                  {URGENCIES.map((u) => (
                    <option key={u} value={u}>{u === 'urgent' ? 'Urgent' : 'Routine'}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        ))}

        {!readOnly && (
          <button
            type="button"
            className="btn btn-outline"
            onClick={addTest}
            disabled={busy || tests.length >= MAX_TESTS}
          >
            + Add test
          </button>
        )}
      </div>

      {/* Advice + follow-up */}
      <div className="card pf">
        <label htmlFor="advice">Advice (diet, rest, what to avoid) (optional)</label>
        <textarea
          id="advice"
          rows={4}
          maxLength={MAX_ADVICE}
          style={areaStyle}
          value={advice}
          disabled={readOnly || busy}
          onChange={(e) => {
            setAdvice(e.target.value);
            touch();
          }}
        />

        <label htmlFor="followup">Follow-up (e.g. after 5 days, or if not better) (optional)</label>
        <input
          id="followup"
          type="text"
          maxLength={MAX_FOLLOW_UP}
          value={followUp}
          disabled={readOnly || busy}
          onChange={(e) => {
            setFollowUp(e.target.value);
            touch();
          }}
        />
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