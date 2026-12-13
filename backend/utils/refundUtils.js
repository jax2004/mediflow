import Razorpay from 'razorpay';
import Payment from '../models/Payment.js';
import Appointment from '../models/Appointment.js';

// Create the client only when needed, because .env is loaded after imports run
let razorpay;
export const getRazorpay = () => {
  if (!razorpay) {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }
  return razorpay;
};

// Full refund for a payment marked "refund_pending".
// Returns "refunded" or "pending". It never throws.
export const refundPayment = async (paymentDocId) => {
  try {
    const payment = await Payment.findById(paymentDocId);
    if (!payment) return 'pending';
    if (payment.status === 'refunded') return 'refunded';
    if (payment.status !== 'refund_pending') return 'pending';

    const client = getRazorpay();
    let remote = await client.payments.fetch(payment.paymentId);

    // Only a captured payment can be refunded
    if (remote.status === 'authorized') {
      remote = await client.payments.capture(payment.paymentId, payment.amount, payment.currency);
    }

    // Skip the refund call if the money was already returned
    let refundId = null;
    const alreadyRefunded =
      remote.status === 'refunded' || (remote.amount_refunded ?? 0) >= payment.amount;
    if (!alreadyRefunded) {
      if (remote.status !== 'captured') return 'pending';
      const refund = await client.payments.refund(payment.paymentId, {
        amount: payment.amount,
        speed: 'normal',
        notes: { orderId: payment.orderId },
      });
      refundId = refund.id;
    }

    payment.status = 'refunded';
    if (refundId) payment.refundId = refundId;
    await payment.save();

    if (payment.appointment) {
      await Appointment.updateOne(
        { _id: payment.appointment },
        { $set: { paymentStatus: 'refunded' } }
      );
    }
    return 'refunded';
  } catch (err) {
    console.error('refundPayment error:', err.error?.description || err.message);
    return 'pending';
  }
};
