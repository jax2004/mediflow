import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { drName, prettyDate } from '../utils/helpers.js';
import { issuedOn } from '../utils/prescription.js';

const LIMIT = 6;

export default function Prescriptions() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // load the list (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .get('/prescriptions/my', { params: { page, limit: LIMIT } })
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page]);

  const goPage = (p) => {
    setPage(p);
    setData(null);
  };

  return (
    <div>
      <h2>My prescriptions</h2>

      {loading && !data && <p className="muted center">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {data && data.prescriptions.length === 0 && (
        <div className="card center">
          <p className="muted">No prescriptions yet.</p>
          <p className="muted">A prescription appears here after your doctor issues it.</p>
          <Link to="/appointments">My appointments</Link>
        </div>
      )}

      {data &&
        data.prescriptions.map((p) => (
          <div key={p._id} className="card appt">
            <div className="appt-top">
              <div>
                <p className="doc-name">{drName(p.doctor?.name)}</p>
                <p className="doc-spec">{p.doctor?.specialization}</p>
              </div>
              <span className="badge completed">issued</span>
            </div>

            {p.appointment && (
              <p style={{ margin: '8px 0' }}>
                Appointment: <strong>{prettyDate(p.appointment.date)}</strong>,{' '}
                {p.appointment.startTime} IST · {p.appointment.mode}
              </p>
            )}
            <p className="muted" style={{ margin: 0 }}>
              Issued on {issuedOn(p.issuedAt)} · {p.medicines.length}{' '}
              {p.medicines.length === 1 ? 'medicine' : 'medicines'}
            </p>

            <div className="doc-meta">
              {p.medicines.map((m, i) => (
                <span key={i} className="chip">{m.name}</span>
              ))}
            </div>

            {p.appointment && (
              <Link
                className="btn"
                style={{ marginTop: 12 }}
                to={`/prescriptions/${p.appointment._id}`}
              >
                View details
              </Link>
            )}
          </div>
        ))}

      {data && data.totalPages > 1 && (
        <div className="appt-pager">
          <button className="btn btn-outline" disabled={page <= 1} onClick={() => goPage(page - 1)}>
            Previous
          </button>
          <span className="muted">Page {page} of {data.totalPages}</span>
          <button
            className="btn btn-outline"
            disabled={page >= data.totalPages}
            onClick={() => goPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}