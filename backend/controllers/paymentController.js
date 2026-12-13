import Razorpay from 'razorpay';
import Doctor from '../models/Doctor.js';
import SlotLock from '../models/SlotLock.js';
import Payment from '../models/Payment.js';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

// Create the client only when needed, because .env is loaded after imports run
let razorpay;
const getRazorpay = () => {
  if (!razorpay) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpay;
};

// Only safe fields go to the client. Key secret is never sent.
const sendOrder = (res, code, message, payment) =>
  res.status(code).json({
    message,
    orderId: payment.orderId,
    amount: payment.amount,
    currency: payment.currency,
    keyId: process.env.RAZORPAY_KEY_ID,
  });

// POST /api/payments/order  (patient only)
export const createOrder = async (req, res) => {
  try {
    const { lockId } = req.body ?? {};

    if (typeof lockId !== 'string' || !OBJECT_ID_RE.test(lockId)) {
      return res.status(400).json({ message: 'Valid lockId is required' });
    }

    // Another patient's lock gets 404 (no info leak)
    const lock = await SlotLock.findById(lockId);
    if (!lock || !lock.patient.equals(req.user._id)) {
      return res.status(404).json({ message: 'Lock not found' });
    }

    if (lock.status !== 'active') {
      return res.status(409).json({ message: 'Lock is no longer active' });
    }
    if (lock.expiresAt <= new Date()) {
      lock.status = 'expired';
      await lock.save();
      return res.status(409).json({ message: 'Lock has expired, please select the slot again' });
    }

    const doctor = await Doctor.findById(lock.doctor);
    if (!doctor || doctor.verificationStatus !== 'approved') {
      return res.status(404).json({ message: 'Doctor not available' });
    }

    // Same lock again: return the old order, do not create a new one
    const existing = await Payment.findOne({ lock: lock._id });
    if (existing) {
      if (existing.status !== 'created') {
        return res.status(409).json({ message: `Payment is already ${existing.status}` });
      }
      return sendOrder(res, 200, 'Order already created', existing);
    }

    // Amount comes from the doctor profile only. Razorpay needs paise.
    const amount = Math.round((doctor.fees ?? 0) * 100);
    if (amount < 100) {
      return res.status(400).json({ message: 'Doctor fees must be at least 1 rupee' });
    }

    let order;
    try {
      order = await getRazorpay().orders.create({
        amount,
        currency: 'INR',
        receipt: lockId,
        notes: { lockId, patientId: req.user._id.toString() },
      });
    } catch (err) {
      // Two requests together: the other one may have saved the order already
      const saved = await Payment.findOne({ lock: lock._id });
      if (saved) return sendOrder(res, 200, 'Order already created', saved);

      console.error('Razorpay order error:', err.error?.description || err.message);
      return res.status(502).json({ message: 'Could not create payment order' });
    }

    let payment;
    try {
      payment = await Payment.create({
        lock: lock._id,
        patient: lock.patient,
        doctor: lock.doctor,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt,
      });
    } catch (err) {
      if (err.code === 11000) {
        const saved = await Payment.findOne({ lock: lock._id });
        if (saved) return sendOrder(res, 200, 'Order already created', saved);
      }
      throw err;
    }

    return sendOrder(res, 201, 'Order created', payment);
  } catch (error) {
    console.error('createOrder error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};