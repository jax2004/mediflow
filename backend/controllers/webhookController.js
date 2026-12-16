import crypto from 'crypto';
import Payment from '../models/Payment.js';
import { confirmBooking } from '../utils/bookingUtils.js';

// Signature is made from the raw body and the webhook secret
const isFromRazorpay = (rawBody, signature) => {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest('hex');
  return (
    signature.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  );
};

// POST /api/payments/webhook  (called by Razorpay, no login token)
export const razorpayWebhook = async (req, res) => {
  try {
    if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
      console.error('RAZORPAY_WEBHOOK_SECRET is missing');
      return res.status(500).json({ message: 'Server error' });
    }

    const signature = req.get('x-razorpay-signature');
    if (!signature || !Buffer.isBuffer(req.body) || !isFromRazorpay(req.body, signature)) {
      return res.status(400).json({ message: 'Invalid signature' });
    }

    let data;
    try {
      data = JSON.parse(req.body.toString('utf8'));
    } catch {
      return res.status(400).json({ message: 'Invalid body' });
    }

    // 200 for events we do not use, so Razorpay does not send them again
    if (data?.event !== 'payment.captured') {
      return res.json({ message: 'Event ignored' });
    }

    const entity = data.payload?.payment?.entity;
    if (typeof entity?.order_id !== 'string' || typeof entity?.id !== 'string') {
      return res.json({ message: 'Event ignored' });
    }

    const payment = await Payment.findOne({ orderId: entity.order_id });
    if (!payment) return res.json({ message: 'Order not found, ignored' });

    if (entity.amount !== payment.amount || entity.currency !== payment.currency) {
      console.error('Webhook amount mismatch for order', payment.orderId);
      return res.json({ message: 'Amount mismatch, ignored' });
    }

    const { message, refund } = await confirmBooking(payment, entity.id);
    console.log('Webhook:', req.get('x-razorpay-event-id') ?? '-', message);
    return res.json({ message, refund });
  } catch (error) {
    // 500 makes Razorpay retry later
    console.error('razorpayWebhook error:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};