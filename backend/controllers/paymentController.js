import crypto from 'crypto';
import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import SlotLock from '../models/SlotLock.js';
import Payment from '../models/Payment.js';
import Appointment from '../models/Appointment.js';
import { getRazorpay, refundPayment } from '../utils/refundUtils.js';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const ORDER_ID_RE = /^order_[A-Za-z0-9]+$/;
const PAYMENT_ID_RE = /^pay_[A-Za-z0-9]+$/;
const SIGNATURE_RE = /^[a-f\d]{64}$/i;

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

// Date to "HH:MM" in IST
const hhmmIST = (d) =>
  new Date(d.getTime() + 330 * 60 * 1000).toISOString().substring(11, 16);

// Check that the values really came from Razorpay
const isValidSignature = (orderId, paymentId, signature) => {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature.toLowerCase()));
};

const sendAppointment = (res, code, message, a) =>
  res.status(code).json({
    message,
    appointment: {
      id: a._id,
      doctorId: a.doctor,
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime,
      startAt: a.startAt,
      endAt: a.endAt,
      mode: a.mode,
      fees: a.fees,
      status: a.status,
      paymentStatus: a.paymentStatus,
    },
  });

// Reply for a payment that could not be booked
const sendRefundStatus = (res, result, reason) =>
  res.status(409).json({
    message:
      result === 'refunded'
        ? `Booking not possible: ${reason}. Your payment has been refunded.`
        : `Booking not possible: ${reason}. Refund is pending.`,
    refund: result,
  });

// POST /api/payments/verify  (patient only)
export const verifyPayment = async (req, res) => {
  try {
    const {
      orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
    } = req.body ?? {};

    if (typeof orderId !== 'string' || !ORDER_ID_RE.test(orderId)) {
      return res.status(400).json({ message: 'Valid orderId is required' });
    }
    if (typeof paymentId !== 'string' || !PAYMENT_ID_RE.test(paymentId)) {
      return res.status(400).json({ message: 'Valid razorpay_payment_id is required' });
    }
    if (typeof signature !== 'string' || !SIGNATURE_RE.test(signature)) {
      return res.status(400).json({ message: 'Valid razorpay_signature is required' });
    }

    // Only the patient's own order
    let payment = await Payment.findOne({ orderId, patient: req.user._id });
    if (!payment) {
      return res.status(404).json({ message: 'Order not found' });
    }

    // Use the orderId saved in our DB
    if (!isValidSignature(payment.orderId, paymentId, signature)) {
      return res.status(400).json({ message: 'Payment verification failed' });
    }

    if (payment.status === 'refunded') {
      return res.status(409).json({ message: 'Payment is already refunded' });
    }
    // An earlier refund did not finish, so try again
    if (payment.status === 'refund_pending') {
      const result = await refundPayment(payment._id);
      return sendRefundStatus(res, result, payment.refundReason ?? 'booking was cancelled');
    }

    // Mark paid and reserve one appointment id for this payment.
    // Repeat requests reuse this id, so a second appointment cannot be made.
    if (!payment.appointment) {
      const claimed = await Payment.findOneAndUpdate(
        { _id: payment._id, appointment: null, status: { $in: ['created', 'paid'] } },
        {
          $set: {
            status: 'paid',
            paymentId,
            appointment: new mongoose.Types.ObjectId(),
          },
        },
        { returnDocument: 'after' }
      );
      payment = claimed ?? (await Payment.findById(payment._id));
      if (!payment.appointment) {
        return res.status(409).json({ message: `Payment is ${payment.status}` });
      }
    }

    // Already booked for this payment
    const done = await Appointment.findById(payment.appointment);
    if (done) {
      return sendAppointment(res, 200, 'Payment already verified', done);
    }

    // Money is received but booking is not possible, so refund it
    const fail = async (reason) => {
      await Payment.updateOne(
        { _id: payment._id, appointment: payment.appointment },
        { $set: { appointment: null, status: 'refund_pending', refundReason: reason } }
      );
      const result = await refundPayment(payment._id);
      return sendRefundStatus(res, result, reason);
    };

    const lock = await SlotLock.findById(payment.lock);
    if (!lock) return fail('the slot lock was not found');
    if (lock.startAt <= new Date()) return fail('the slot time has passed');

    const doctor = await Doctor.findById(lock.doctor);
    if (!doctor || doctor.verificationStatus !== 'approved') {
      return fail('the doctor is not available');
    }

    // Is another patient holding this slot right now?
    const heldByOther = await SlotLock.exists({
      doctor: lock.doctor,
      startAt: lock.startAt,
      patient: { $ne: lock.patient },
      status: 'active',
      expiresAt: { $gt: new Date() },
    });
    if (heldByOther) return fail('the slot is taken by another patient');

    let appointment;
    try {
      appointment = await Appointment.create({
        _id: payment.appointment,
        patient: lock.patient,
        doctor: lock.doctor,
        date: lock.date,
        startTime: hhmmIST(lock.startAt),
        endTime: hhmmIST(lock.endAt),
        startAt: lock.startAt,
        endAt: lock.endAt,
        mode: lock.mode,
        fees: payment.amount / 100, // the amount actually paid
        paymentStatus: 'paid',
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
      // Same payment may have booked it a moment ago
      const same = await Appointment.findById(payment.appointment);
      if (same) return sendAppointment(res, 200, 'Payment already verified', same);
      return fail('the slot is already booked');
    }

    lock.status = 'booked';
    await lock.save();

    // Release this patient's other lock on the same slot, if any
    await SlotLock.updateMany(
      { doctor: lock.doctor, startAt: lock.startAt, status: 'active' },
      { $set: { status: 'released' } }
    );

    return sendAppointment(res, 201, 'Payment verified, appointment confirmed', appointment);
  } catch (error) {
    console.error('verifyPayment error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};

// POST /api/payments/retry-refunds  (admin only)
export const retryRefunds = async (req, res) => {
  try {
    const pending = await Payment.find({ status: 'refund_pending' }).select('_id').limit(20);
    let refunded = 0;
    for (const p of pending) {
      if ((await refundPayment(p._id)) === 'refunded') refunded += 1;
    }
    return res.json({ total: pending.length, refunded, pending: pending.length - refunded });
  } catch (error) {
    console.error('retryRefunds error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};
