import mongoose from 'mongoose';

// Allowed values (also used by the controller)
export const DOSAGES = ['1-0-0', '0-1-0', '0-0-1', '1-1-0', '1-0-1', '0-1-1', '1-1-1'];
export const TIMINGS = ['before_meal', 'after_meal'];

// One medicine row (no separate _id needed)
const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    dosage: { type: String, enum: DOSAGES, required: true },
    timing: { type: String, enum: TIMINGS, required: true },
    durationDays: { type: Number, required: true, min: 1, max: 90 },
    note: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { _id: false }
);

const prescriptionSchema = new mongoose.Schema(
  {
    // One prescription per appointment
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      required: true,
      unique: true,
    },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    medicines: { type: [medicineSchema], default: [] },
    status: { type: String, enum: ['draft', 'issued'], default: 'draft' },
    issuedAt: { type: Date, default: null },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export default mongoose.model('Prescription', prescriptionSchema);