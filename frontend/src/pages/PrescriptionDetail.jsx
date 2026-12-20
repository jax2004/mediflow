import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { drName, prettyDate } from '../utils/helpers.js';
import {
  dosageLabel,
  timingLabel,
  issuedOn,
  downloadPrescriptionPdf,
} from '../utils/prescription.js';

const PHARMACIES = [
  { key: 'onemg', label: '1mg' },
  { key: 'netmeds', label: 'Netmeds' },
  { key: 'apollo', label: 'Apollo Pharmacy' },
];

export default function PrescriptionDetail() {
  const { appointmentId } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');

  // load the prescription (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setData(null);
    api
      .get(`/prescriptions/my/appointment/${appointmentId}`)
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [appointmentId]);

  const handlePdf = async () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      await downloadPrescriptionPdf(appointmentId, `prescription-${data.appointment.date}.pdf`);
    } catch (err) {
      setPdfError(err.message);
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) return <p className="muted center">Loading...</p>;

  if (error) {
    return (
      <div className="card center">
        <p className="error">{error}</p>
        <p>
          <Link to="/prescriptions">Back to prescriptions</Link>
        </p>
      </div>
    );
  }

  if (!data) return null;

const { prescription, appointment, doctor, patient } = data;
  // older prescriptions have none of the new fields: show a section only when it has content
  const tests = prescription.tests || [];
  const regLine = doctor.registrationNumber
    ? `Reg. No. ${doctor.registrationNumber}${doctor.councilName ? ` (${doctor.councilName})` : ''}`
    : '';

  return (
    <div>
      <p style={{ margin: '0 0 12px' }}>
        <Link to="/prescriptions">← All prescriptions</Link>
      </p>

      <div className="card">
        <div className="appt-top">
          <div>
            <h2 style={{ margin: 0 }}>Prescription</h2>
            <p className="doc-name" style={{ marginTop: 8 }}>{drName(doctor.name)}</p>
            <p className="doc-spec">{doctor.specialization}</p>
            {doctor.qualification && <p className="muted" style={{ margin: '2px 0 0' }}>{doctor.qualification}</p>}
            {regLine && <p className="muted" style={{ margin: '2px 0 0' }}>{regLine}</p>}
          </div>
          <span className="badge completed">{prescription.status}</span>
        </div>
          {patient?.name && (
          <p style={{ margin: '10px 0 0' }}>
            Patient: <strong>{patient.name}</strong>
          </p>
        )}
        <p style={{ margin: '4px 0 0' }}>
          Appointment: <strong>{prettyDate(appointment.date)}</strong>, {appointment.startTime}-
          {appointment.endTime} IST · {appointment.mode}
        </p>
        <p className="muted" style={{ margin: '4px 0 0' }}>
          Issued on {issuedOn(prescription.issuedAt)}
        </p>

        <div style={{ marginTop: 14 }}>
          <button className="btn" onClick={handlePdf} disabled={pdfBusy}>
            {pdfBusy ? 'Preparing PDF...' : 'Download PDF'}
          </button>
        </div>
        {pdfError && <p className="error" style={{ marginTop: 10 }}>{pdfError}</p>}
      </div>

      {prescription.diagnosis && (
        <>
          <h3>Diagnosis</h3>
          <div className="card">
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{prescription.diagnosis}</p>
          </div>
        </>
      )}

      <h3>Medicines ({prescription.medicines.length})</h3>

      {prescription.medicines.map((m, i) => (
        <div key={i} className="med-card">
          <p className="med-name">{i + 1}. {m.name}</p>
          <div className="doc-meta">
            <span className="chip">Dosage: {dosageLabel(m.dosage)}</span>
            <span className="chip">{timingLabel(m.timing)}</span>
            <span className="chip">{m.durationDays} {m.durationDays === 1 ? 'day' : 'days'}</span>
          </div>
          {m.note && <p className="med-note">Note: {m.note}</p>}

          {m.links && (
            <div className="med-links">
              {PHARMACIES.map((ph) =>
                m.links[ph.key] ? (
                  <a
                    key={ph.key}
                    className="link-pill"
                    href={m.links[ph.key]}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {ph.label}
                  </a>
                ) : null
              )}
            </div>
          )}
        </div>
      ))}

      <p className="muted">
        Pharmacy links open a search page in a new tab. MediFlow does not sell medicines.
      </p>

      {tests.length > 0 && (
        <>
          <h3>Tests advised ({tests.length})</h3>
          {tests.map((t, i) => (
            <div key={i} className="med-card">
              <p className="med-name">{i + 1}. {t.name}</p>
              <div className="doc-meta">
                <span className="chip">{t.urgency === 'urgent' ? 'Urgent' : 'Routine'}</span>
              </div>
              {t.instruction && <p className="med-note">Instruction: {t.instruction}</p>}
            </div>
          ))}
        </>
      )}

      {prescription.advice && (
        <>
          <h3>Advice</h3>
          <div className="card">
            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{prescription.advice}</p>
          </div>
        </>
      )}

      {prescription.followUp && (
        <>
          <h3>Follow-up</h3>
          <div className="card">
            <p style={{ margin: 0 }}>{prescription.followUp}</p>
          </div>
        </>
      )}
    </div>
  );
}