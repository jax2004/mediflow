import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { drName, prettyDate } from '../utils/helpers.js';

const LIMIT = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

// a confirmed appointment whose time is over is shown as "passed"
const statusLabel = (a) =>
  a.status === 'confirmed' && new Date(a.endAt) <= new Date() ? 'passed' : a.status;

const refundText = (refund) => {
  if (refund === 'refunded') return 'Your refund has been initiated.';
  if (refund === 'not_eligible') {
    return 'No refund, because it was cancelled less than 24 hours before the start.';
  }
  if (refund === 'not_applicable') return '';
  return 'Your refund is pending.';
};
const paymentLabel = (a) => {
  if (a.status !== 'cancelled') return `Payment: ${a.paymentStatus}`;
  if (a.paymentStatus === 'refunded') return 'Refund: refunded';
  if (a.paymentStatus === 'paid') return 'Refund: not eligible (cancelled less than 24 hours before)';
  return null;
};
export default function MyAppointments() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const [confirmId, setConfirmId] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [notice, setNotice] = useState('');

  // load the list (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .get('/appointments/my', { params: { type: tab, page, limit: LIMIT } })
      .then((res) => {
        if (cancelled) return;
        // last item of the last page was removed: go one page back
        if (res.data.appointments.length === 0 && page > 1) {
          setPage(page - 1);
          return;
        }
        setData(res.data);
      })
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tab, page, reload]);

  const changeTab = (t) => {
    if (t === tab) return;
    setTab(t);
    setPage(1);
    setData(null);
    setConfirmId(null);
    setCancelError('');
  };

  const goPage = (p) => {
    setPage(p);
    setData(null);
    setConfirmId(null);
    setCancelError('');
  };

  const openCancel = (id) => {
    setConfirmId(id);
    setReason('');
    setCancelError('');
    setNotice('');
  };

  const doCancel = async (a) => {
    setBusy(true);
    setCancelError('');
    try {
      const body = reason.trim() ? { cancelReason: reason.trim() } : {};
      const res = await api.patch(`/appointments/${a.id}/cancel`, body);
      setNotice(`Appointment cancelled. ${refundText(res.data.refund)}`.trim());
      setConfirmId(null);
      setReload((n) => n + 1);
    } catch (err) {
      setCancelError(errMsg(err));
      if (err.response?.status === 409) setReload((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <div className="container">
      <h2>My appointments</h2>

      <div className="tabs">
        <button
          className={tab === 'upcoming' ? 'btn' : 'btn btn-outline'}
          onClick={() => changeTab('upcoming')}
        >
          Upcoming
        </button>
        <button
          className={tab === 'past' ? 'btn' : 'btn btn-outline'}
          onClick={() => changeTab('past')}
        >
          Past
        </button>
      </div>

      {notice && <p className="success">{notice}</p>}
      {loading && !data && <p className="muted center">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {data && data.appointments.length === 0 && (
        <div className="card center">
          <p className="muted">
            {tab === 'upcoming' ? 'No upcoming appointments.' : 'No past appointments.'}
          </p>
          {tab === 'upcoming' && <Link to="/doctors">Find a doctor</Link>}
        </div>
      )}

      {data &&
        data.appointments.map((a) => {
          const label = statusLabel(a);
          const clinic = a.doctor?.clinic || {};
          const canCancel = a.status === 'confirmed' && new Date(a.startAt) > new Date();
          const early = new Date(a.startAt) - Date.now() >= DAY_MS;

          return (
            <div key={a.id} className="card appt">
              <div className="appt-top">
                <div>
                  <p className="doc-name">{drName(a.doctor?.name)}</p>
                  <p className="doc-spec">{a.doctor?.specialization}</p>
                </div>
                <span className={`badge ${label}`}>{label}</span>
              </div>

              <p style={{ margin: '8px 0' }}>
                <strong>{prettyDate(a.date)}</strong>, {a.startTime}-{a.endTime} IST · {a.mode}
              </p>
              <p className="muted" style={{ margin: 0 }}>
                Fees ₹{a.fees}
                {paymentLabel(a) && ` · ${paymentLabel(a)}`}
             </p>
              {a.mode === 'offline' && (clinic.name || clinic.address || clinic.city) && (
                <p className="muted" style={{ margin: '4px 0 0' }}>
                  {[clinic.name, clinic.address, clinic.city].filter(Boolean).join(', ')}
                </p>
              )}
                {a.status === 'completed' && (
                <Link
                  className="btn btn-outline"
                  style={{ marginTop: 12 }}
                  to={`/prescriptions/${a.id}`}
                >
                  View prescription
                </Link>
              )}
              {canCancel && confirmId !== a.id && (
                <button
                  className="btn btn-outline"
                  style={{ marginTop: 12 }}
                  onClick={() => openCancel(a.id)}
                >
                  Cancel appointment
                </button>
              )}

              {canCancel && confirmId === a.id && (
                <div className="cancel-box">
                  <strong>Cancel this appointment?</strong>
                  {a.paymentStatus === 'paid' && (
                    <p className="muted" style={{ margin: '6px 0 0' }}>
                      {early
                        ? 'You will get a full refund.'
                        : 'Less than 24 hours left. There will be no refund.'}
                    </p>
                  )}
                  <input
                    type="text"
                    placeholder="Reason (optional)"
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  {cancelError && <p className="error">{cancelError}</p>}
                  <div className="tabs" style={{ margin: 0 }}>
                    <button className="btn" onClick={() => doCancel(a)} disabled={busy}>
                      {busy ? 'Cancelling...' : 'Yes, cancel'}
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => setConfirmId(null)}
                      disabled={busy}
                    >
                      Keep appointment
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

      {data && data.total > LIMIT && (
        <div className="appt-pager">
          <button className="btn btn-outline" disabled={page <= 1} onClick={() => goPage(page - 1)}>
            Previous
          </button>
          <span className="muted">Page {page} of {totalPages}</span>
          <button
            className="btn btn-outline"
            disabled={page >= totalPages}
            onClick={() => goPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}