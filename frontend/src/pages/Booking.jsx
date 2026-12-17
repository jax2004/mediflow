import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api, { errMsg } from '../api/api.js';
import { loadRazorpay } from '../utils/razorpay.js';
import { prettyDate } from '../utils/helpers.js';

const fmt = (sec) =>
  `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

export default function Booking() {
  const { state } = useLocation(); // { doctorId, doctorLabel, fees, date, slot, mode }

  // phase: locking | ready | expired | lockError | verifying | verifyError | failed | success
  const [phase, setPhase] = useState('locking');
  const [lock, setLock] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null); // paid data waiting for verify
  const [result, setResult] = useState(null);

  // 1. lock the slot when the page opens
  useEffect(() => {
    if (!state) return;
    let cancelled = false;
    api
      .post('/appointments/lock', {
        doctorId: state.doctorId,
        date: state.date,
        startTime: state.slot.startTime,
        mode: state.mode,
      })
      .then((res) => {
        if (cancelled) return;
        setLock(res.data.lock);
        setPhase('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setError(errMsg(err));
        setPhase('lockError');
      });
    return () => {
      cancelled = true;
    };
  }, [state]);

  // 2. countdown from the lock expiry time
  useEffect(() => {
    if (!lock) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((new Date(lock.expiresAt) - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setPhase((p) => (p === 'ready' ? 'expired' : p));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [lock]);

  // 3. confirm the booking on the server (201 and 200 are both success)
  const verify = async (data) => {
    setPending(data);
    setPhase('verifying');
    setError('');
    try {
      const res = await api.post('/payments/verify', data);
      setResult(res.data.appointment);
      setPhase('success');
    } catch (err) {
      if (err.response?.status === 409) {
        // booking not possible, backend message says if money is refunded
        setError(errMsg(err));
        setPhase('failed');
      } else {
        setError(errMsg(err));
        setPhase('verifyError');
      }
    }
  };

  // 4. create order and open Razorpay checkout
  const onPay = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/payments/order', { lockId: lock.id });
      await loadRazorpay();
      const rzp = new window.Razorpay({
        key: data.keyId,
        order_id: data.orderId,
        name: 'MediFlow',
        description: `Appointment with ${state.doctorLabel}`,
        handler: (r) =>
          verify({
            orderId: data.orderId,
            razorpay_payment_id: r.razorpay_payment_id,
            razorpay_signature: r.razorpay_signature,
          }),
      });
      rzp.on('payment.failed', (r) =>
        setError(r.error?.description || 'Payment failed. Please try again.')
      );
      rzp.open();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  // opened /book directly, without choosing a slot
  if (!state) {
    return (
      <div className="container booking">
        <div className="card center">
          <p>No slot selected.</p>
          <Link to="/doctors">Find a doctor</Link>
        </div>
      </div>
    );
  }

  const backLink = <Link to={`/doctors/${state.doctorId}`}>← Choose another slot</Link>;

  if (phase === 'locking') {
    return (
      <div className="container booking">
        <p className="muted center">Holding your slot...</p>
      </div>
    );
  }

  if (phase === 'lockError') {
    return (
      <div className="container booking">
        <div className="card">
          <p className="error">{error}</p>
          {backLink}
        </div>
      </div>
    );
  }

  if (phase === 'expired') {
    return (
      <div className="container booking">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Slot hold expired</h3>
          <p className="muted">
            The 5 minute hold on this slot has ended. Please select the slot again.
          </p>
          {backLink}
        </div>
      </div>
    );
  }

  if (phase === 'verifying') {
    return (
      <div className="container booking">
        <div className="card center">
          <p>Confirming your payment...</p>
          <p className="muted">Please do not close or refresh this page.</p>
        </div>
      </div>
    );
  }

  if (phase === 'verifyError') {
    return (
      <div className="container booking">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Could not confirm yet</h3>
          <p className="error">{error}</p>
          <p className="muted">Your payment was received. Do not pay again. Try confirming again.</p>
          <button className="btn" onClick={() => verify(pending)}>
            Retry confirmation
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'failed') {
    return (
      <div className="container booking">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Booking not completed</h3>
          <p className="error">{error}</p>
          <Link to="/doctors">Back to doctors</Link>
        </div>
      </div>
    );
  }

  if (phase === 'success') {
    return (
      <div className="container booking">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Appointment confirmed ✓</h3>
          <div className="booking-row"><span className="muted">Doctor</span><span>{state.doctorLabel}</span></div>
          <div className="booking-row"><span className="muted">Date</span><span>{prettyDate(result.date)}</span></div>
          <div className="booking-row"><span className="muted">Time</span><span>{result.startTime}-{result.endTime} IST</span></div>
          <div className="booking-row"><span className="muted">Mode</span><span>{result.mode}</span></div>
          <div className="booking-row"><span className="muted">Paid</span><span>₹{result.fees}</span></div>
          <p style={{ marginTop: 16 }}>
            <Link className="btn" to="/appointments">My appointments</Link>
          </p>
        </div>
      </div>
    );
  }

  // phase === 'ready'
  return (
    <div className="container booking">
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Confirm and pay</h3>

        <div className={`timer ${secondsLeft <= 60 ? 'low' : ''}`}>{fmt(secondsLeft)}</div>
        <p className="muted center" style={{ marginTop: 0 }}>Your slot is held for this time</p>

        <div className="booking-row"><span className="muted">Doctor</span><span>{state.doctorLabel}</span></div>
        <div className="booking-row"><span className="muted">Date</span><span>{prettyDate(state.date)}</span></div>
        <div className="booking-row"><span className="muted">Time</span><span>{state.slot.startTime}-{state.slot.endTime} IST</span></div>
        <div className="booking-row"><span className="muted">Mode</span><span>{state.mode}</span></div>
        <div className="booking-row"><span className="muted">Fees</span><span>₹{state.fees}</span></div>

        {error && <p className="error">{error}</p>}

        <button
          className="btn"
          style={{ width: '100%', marginTop: 16 }}
          onClick={onPay}
          disabled={busy}
        >
          {busy ? 'Please wait...' : `Pay ₹${state.fees}`}
        </button>
        <p className="muted center">Test mode: no real money is charged.</p>
        {backLink}
      </div>
    </div>
  );
}