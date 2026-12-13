import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    // one lock = one order
    lock: { type: mongoose.Schema.Types.ObjectId, ref: 'SlotLock', required: true, unique: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    orderId: { type: String, required: true, unique: true }, // Razorpay order id
    paymentId: { type: String, default: null }, // set after payment is verified
    amount: { type: Number, required: true, min: 100 }, // in paise
    currency: { type: String, default: 'INR' },
    receipt: { type: String, required: true },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed', 'refund_pending', 'refunded'],
      default: 'created',
    },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    refundId: { type: String, default: null },
    refundReason: { type: String, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('Payment', paymentSchema);
