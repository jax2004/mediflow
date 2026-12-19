import { useEffect, useState } from 'react';
import api, { errMsg } from '../api/api.js';
import { drName } from '../utils/helpers.js';

const TABS = ['pending', 'approved', 'rejected'];
const NMC_URL = 'https://www.nmc.org.in/information-desk/indian-medical-register';

export default function AdminDoctors() {
  const [tab, setTab] = useState('pending');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  const [rejectId, setRejectId] = useState(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [rowError, setRowError] = useState(null); // { id, message }
  const [notice, setNotice] = useState('');

  // load doctors of the selected status (stale-response guard)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .get('/admin/doctors', { params: { status: tab } })
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [tab, reload]);

  const changeTab = (t) => {
    if (t === tab) return;
    setTab(t);
    setData(null);
    setRejectId(null);
    setRowError(null);
    setNotice('');
  };

  const openReject = (id) => {
    setRejectId(id);
    setReason('');
    setRowError(null);
    setNotice('');
  };

  const verify = async (d, status) => {
    setRowError(null);
    setNotice('');
    let body = { status };
    if (status === 'rejected') {
      if (!reason.trim()) {
        setRowError({ id: d._id, message: 'Please enter a rejection reason.' });
        return;
      }
      body = { status, rejectionReason: reason.trim() };
    }
    setBusyId(d._id);
    try {
      await api.patch(`/admin/doctors/${d._id}/verify`, body);
      setNotice(`${drName(d.user?.name)} was ${status}.`);
      setRejectId(null);
      setReload((n) => n + 1);
    } catch (err) {
      setRowError({ id: d._id, message: errMsg(err) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <h2>Verify doctors</h2>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t}
            className={tab === t ? 'btn' : 'btn btn-outline'}
            style={{ textTransform: 'capitalize' }}
            onClick={() => changeTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {notice && <p className="success" style={{ marginBottom: 12 }}>{notice}</p>}
      {loading && !data && <p className="muted center">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {data && (
        <p className="muted">
          {data.count} {tab} {data.count === 1 ? 'doctor' : 'doctors'}
        </p>
      )}

      {data && data.doctors.length === 0 && (
        <div className="card center">
          <p className="muted">No {tab} doctors.</p>
        </div>
      )}

      {data &&
        data.doctors.map((d) => {
          const busy = busyId === d._id;
          return (
            <div key={d._id} className="card appt">
              <div className="appt-top">
                <div>
                  <p className="doc-name">{drName(d.user?.name)}</p>
                  <p className="muted" style={{ margin: '2px 0 0' }}>
                    {d.user?.email}
                    {d.user?.phone && ` · ${d.user.phone}`}
                  </p>
                </div>
                <span className={`badge ${d.verificationStatus}`}>{d.verificationStatus}</span>
              </div>

              <p style={{ margin: '8px 0 0' }}>
                <strong>{d.specialization}</strong>
                {d.qualification && ` · ${d.qualification}`}
              </p>
              <p className="muted" style={{ margin: '4px 0 0' }}>
                {d.experienceYears} yrs experience · Fees ₹{d.fees} ·{' '}
                {(d.consultationModes || []).join(', ')}
              </p>
                <p style={{ margin: '4px 0 0' }}>
                Registration: <strong>{d.registrationNumber || 'not provided'}</strong>
                {d.councilName && ` · ${d.councilName}`}
              </p>
              <p className="muted" style={{ margin: '4px 0 0' }}>
                <a href={NMC_URL} target="_blank" rel="noreferrer">Check on NMC register</a>{' '}
                (a missing result does not prove the doctor is unregistered)
              </p>
              {(d.clinic?.name || d.clinic?.city) && (
                <p className="muted" style={{ margin: '4px 0 0' }}>
                  Clinic: {[d.clinic?.name, d.clinic?.address, d.clinic?.city]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              )}
              <p className="muted" style={{ margin: '4px 0 0' }}>
                Schedule:{' '}
                {d.availability?.length
                  ? d.availability.map((a) => `${a.day} ${a.startTime}-${a.endTime}`).join(', ')
                  : 'not set'}
              </p>

              {d.verificationStatus === 'rejected' && d.rejectionReason && (
                <p className="error" style={{ marginTop: 10 }}>
                  Reason: {d.rejectionReason}
                </p>
              )}

              {rejectId !== d._id && (
                <div className="tabs" style={{ margin: '12px 0 0' }}>
                  {d.verificationStatus !== 'approved' && (
                    <button className="btn" onClick={() => verify(d, 'approved')} disabled={busy}>
                      {busy ? 'Saving...' : 'Approve'}
                    </button>
                  )}
                  {d.verificationStatus !== 'rejected' && (
                    <button
                      className="btn btn-outline"
                      onClick={() => openReject(d._id)}
                      disabled={busy}
                    >
                      Reject
                    </button>
                  )}
                </div>
              )}

              {rejectId === d._id && (
                <div className="cancel-box">
                  <strong>Reject this profile?</strong>
                  <input
                    type="text"
                    placeholder="Reason (required)"
                    maxLength={200}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="tabs" style={{ margin: 0 }}>
                    <button className="btn" onClick={() => verify(d, 'rejected')} disabled={busy}>
                      {busy ? 'Saving...' : 'Yes, reject'}
                    </button>
                    <button
                      className="btn btn-outline"
                      onClick={() => setRejectId(null)}
                      disabled={busy}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {rowError?.id === d._id && (
                <p className="error" style={{ marginTop: 10 }}>{rowError.message}</p>
              )}
            </div>
          );
        })}
    </div>
  );
}