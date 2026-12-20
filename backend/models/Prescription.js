import mongoose from 'mongoose';

// Allowed values (also used by the controller)
export const DOSAGES = ['1-0-0', '0-1-0', '0-0-1', '1-1-0', '1-0-1', '0-1-1', '1-1-1'];
export const TIMINGS = ['before_meal', 'after_meal'];
export const TEST_URGENCIES = ['routine', 'urgent'];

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

// One test row, e.g. "Fasting blood sugar" + "Fasting for 8 hours"
const testSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    instruction: { type: String, trim: true, maxlength: 200, default: '' },
    urgency: { type: String, enum: TEST_URGENCIES, default: 'routine' },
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
    diagnosis: { type: String, trim: true, maxlength: 500, default: '' },
    medicines: { type: [medicineSchema], default: [] },
    tests: { type: [testSchema], default: [] },
    advice: { type: String, trim: true, maxlength: 1000, default: '' },
    followUp: { type: String, trim: true, maxlength: 200, default: '' },
    status: { type: String, enum: ['draft', 'issued'], default: 'draft' },
    issuedAt: { type: Date, default: null },
    version: { type: Number, default: 1 },
  },
  { timestamps: true }
);

export default mongoose.model('Prescription', prescriptionSchema);