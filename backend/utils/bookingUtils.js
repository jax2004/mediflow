import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import SlotLock from '../models/SlotLock.js';
import Payment from '../models/Payment.js';
import Appointment from '../models/Appointment.js';
import { refundPayment } from './refundUtils.js';

// Date to "HH:MM" in IST
const hhmmIST = (d) =>
  new Date(d.getTime() + 330 * 60 * 1000).toISOString().substring(11, 16);

const booked = (code, message, a) => ({
  code,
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
const refundReply = (result, reason) => ({
  code: 409,
  message:
    result === 'refunded'
      ? `Booking not possible: ${reason}. Your payment has been refunded.`
      : `Booking not possible: ${reason}. Refund is pending.`,
  refund: result,
});

// Book the appointment for a payment that is already proven to be genuine.
// Safe to call many times (verify and webhook can both call it).
export const confirmBooking = async (payment, paymentId) => {
  if (payment.status === 'refunded') {
    return { code: 409, message: 'Payment is already refunded' };
  }
  // An earlier refund did not finish, so try again
  if (payment.status === 'refund_pending') {
    const result = await refundPayment(payment._id);
    return refundReply(result, payment.refundReason ?? 'booking was cancelled');
  }

  // Mark paid and reserve one appointment id for this payment
  if (!payment.appointment) {
    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, appointment: null, status: { $in: ['created', 'paid'] } },
      { $set: { status: 'paid', paymentId, appointment: new mongoose.Types.ObjectId() } },
      { returnDocument: 'after' }
    );
    payment = claimed ?? (await Payment.findById(payment._id));
    if (!payment.appointment) {
      return { code: 409, message: `Payment is ${payment.status}` };
    }
  }

  // Already booked for this payment
  const done = await Appointment.findById(payment.appointment);
  if (done) return booked(200, 'Payment already verified', done);

  // Money is received but booking is not possible, so refund it
  const fail = async (reason) => {
    // The other request may have booked it just now
    const same = await Appointment.findById(payment.appointment);
    if (same) return booked(200, 'Payment already verified', same);

    await Payment.updateOne(
      { _id: payment._id, appointment: payment.appointment },
      { $set: { appointment: null, status: 'refund_pending', refundReason: reason } }
    );
    const result = await refundPayment(payment._id);
    return refundReply(result, reason);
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
    return fail('the slot is already booked');
  }

  lock.status = 'booked';
  await lock.save();

  // Release this patient's other lock on the same slot, if any
  await SlotLock.updateMany(
    { doctor: lock.doctor, startAt: lock.startAt, status: 'active' },
    { $set: { status: 'released' } }
  );

  return booked(201, 'Payment verified, appointment confirmed', appointment);
};