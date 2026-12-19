import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { prettyDate } from '../utils/helpers.js';

const LIMIT = 6;

// a confirmed appointment whose time is over is shown as "passed"
const statusLabel = (a) =>
  a.status === 'confirmed' && new Date(a.endAt) <= new Date() ? 'passed' : a.status;

const refundText = (refund) => {
  if (refund === 'refunded') return "The patient's full refund has been initiated.";
  if (refund === 'not_applicable') return '';
  return "The patient's refund is pending.";
};

export default function DoctorAppointments() {
  const [tab, setTab] = useState('upcoming');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [noProfile, setNoProfile] = useState(false);
  const [reload, setReload] = useState(0);

  const [confirmId, setConfirmId] = useState(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rowError, setRowError] = useState(null); // { id, message }
  const [notice, setNotice] = useState('');

  // load the list (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = { type: tab, page, limit: LIMIT };
    if (date) params.date = date;

    api
      .get('/appointments/doctor', { params })
      .then((res) => {
        if (cancelled) return;
        setNoProfile(false);
        // last item of the last page was removed: go one page back
        if (res.data.appointments.length === 0 && page > 1) {
          setPage(page - 1);
          return;
        }
        setData(res.data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.response?.status === 404) setNoProfile(true);
        else setError(errMsg(err));
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tab, date, page, reload]);

  const resetView = () => {
    setPage(1);
    setData(null);
    setConfirmId(null);
    setRowError(null);
    setNotice('');
  };

  const changeTab = (t) => {
    if (t === tab) return;
    setTab(t);
    resetView();
  };

  const changeDate = (value) => {
    setDate(value);
    resetView();
  };

  const goPage = (p) => {
    setPage(p);
    setData(null);
    setConfirmId(null);
    setRowError(null);
  };

  const openCancel = (id) => {
    setConfirmId(id);
    setReason('');
    setRowError(null);
    setNotice('');
  };

  const doComplete = async (a) => {
    setBusyId(a.id);
    setRowError(null);
    setNotice('');
    try {
      await api.patch(`/appointments/${a.id}/complete`);
      setNotice('Appointment marked as completed.');
      setReload((n) => n + 1);
    } catch (err) {
      setRowError({ id: a.id, message: errMsg(err) });
      if (err.response?.status === 409) setReload((n) => n + 1);
    } finally {
      setBusyId(null);
    }
  };

  const doCancel = async (a) => {
    setBusyId(a.id);
    setRowError(null);
    try {
      const body = reason.trim() ? { cancelReason: reason.trim() } : {};
      const res = await api.patch(`/appointments/${a.id}/cancel`, body);
      setNotice(`Appointment cancelled. ${refundText(res.data.refund)}`.trim());
      setConfirmId(null);
      setReload((n) => n + 1);
    } catch (err) {
      setRowError({ id: a.id, message: errMsg(err) });
      if (err.response?.status === 409) setReload((n) => n + 1);
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  if (noProfile) {
    return (
      <div className="card center">
        <h3 style={{ marginTop: 0 }}>Create your profile first</h3>
        <p className="muted">You need a doctor profile before you can receive appointments.</p>
        <Link className="btn" to="/doctor/profile">Create profile</Link>
      </div>
    );
  }

  return (
    <div>
      <h2>Appointments</h2>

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

      <div className="date-filter">
        <label htmlFor="appt-date" className="muted">Date</label>
        <input
          id="appt-date"
          type="date"
          value={date}
          onChange={(e) => changeDate(e.target.value)}
        />
        {date && (
          <button className="btn btn-outline" onClick={() => changeDate('')}>
            Clear
          </button>
        )}
      </div>

      {notice && <p className="success" style={{ marginBottom: 12 }}>{notice}</p>}
      {loading && !data && <p className="muted center">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {data && data.appointments.length === 0 && (
        <div className="card center">
          <p className="muted">
            {date
              ? 'No appointments on this date.'
              : tab === 'upcoming'
                ? 'No upcoming appointments.'
                : 'No past appointments.'}
          </p>
        </div>
      )}

      {data &&
        data.appointments.map((a) => {
          const label = statusLabel(a);
          const started = new Date(a.startAt) <= new Date();
          const canComplete = a.status === 'confirmed' && started;
          const canCancel = a.status === 'confirmed' && !started;
          const canPrescribe = a.status === 'completed';
          const busy = busyId === a.id;

          return (
            <div key={a.id} className="card appt">
              <div className="appt-top">
                <div>
                  <p className="doc-name">{a.patient?.name || 'Patient'}</p>
                  {a.patient?.phone && (
                    <p className="muted" style={{ margin: '2px 0 0' }}>
                      Phone: {a.patient.phone}
                    </p>
                  )}
                </div>
                <span className={`badge ${label}`}>{label}</span>
              </div>

              <p style={{ margin: '8px 0' }}>
                <strong>{prettyDate(a.date)}</strong>, {a.startTime}-{a.endTime} IST · {a.mode}
              </p>
              <p className="muted" style={{ margin: 0 }}>
                Fees ₹{a.fees}
                {a.status !== 'cancelled' && ` · Payment: ${a.paymentStatus}`}
              </p>

              {canComplete && (
                <button
                  className="btn"
                  style={{ marginTop: 12 }}
                  onClick={() => doComplete(a)}
                  disabled={busy}
                >
                  {busy ? 'Saving...' : 'Mark completed'}
                </button>
              )}
              {canPrescribe && (
                <Link
                  className="btn"
                  style={{ marginTop: 12 }}
                  to={`/doctor/prescription/${a.id}`}
                >
                  Write / view prescription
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
                      The patient will get a full refund.
                    </p>
                  )}
                  <input
                    type="text"
                    placeholder="Reason (optional)"
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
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

              {rowError?.id === a.id && (
                <p className="error" style={{ marginTop: 10 }}>{rowError.message}</p>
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