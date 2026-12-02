import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import Prescription, { DOSAGES, TIMINGS } from '../models/Prescription.js';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i; // 24-hex id check
const MAX_MEDICINES = 10;

// Check medicines array and return a clean copy (only allowed fields)
const validateMedicines = (medicines) => {
  if (!Array.isArray(medicines) || medicines.length < 1 || medicines.length > MAX_MEDICINES) {
    return { error: `medicines must be an array of 1 to ${MAX_MEDICINES} items` };
  }

  const clean = [];
  for (let i = 0; i < medicines.length; i++) {
    const m = medicines[i];
    const row = `medicines[${i}]`;

    // Must be a plain object (blocks strings, arrays, null)
    if (typeof m !== 'object' || m === null || Array.isArray(m)) {
      return { error: `${row} must be an object` };
    }
    // Name must be a string (blocks injection like { "$gt": "" })
    if (typeof m.name !== 'string' || m.name.trim().length < 1 || m.name.trim().length > 100) {
      return { error: `${row}.name must be a string of 1 to 100 characters` };
    }
    if (typeof m.dosage !== 'string' || !DOSAGES.includes(m.dosage)) {
      return { error: `${row}.dosage must be one of: ${DOSAGES.join(', ')}` };
    }
    if (typeof m.timing !== 'string' || !TIMINGS.includes(m.timing)) {
      return { error: `${row}.timing must be one of: ${TIMINGS.join(', ')}` };
    }
    if (!Number.isInteger(m.durationDays) || m.durationDays < 1 || m.durationDays > 90) {
      return { error: `${row}.durationDays must be a whole number from 1 to 90` };
    }
    if (m.note !== undefined && (typeof m.note !== 'string' || m.note.trim().length > 200)) {
      return { error: `${row}.note must be a string up to 200 characters` };
    }

    clean.push({
      name: m.name.trim(),
      dosage: m.dosage,
      timing: m.timing,
      durationDays: m.durationDays,
      note: m.note ? m.note.trim() : '',
    });
  }
  return { clean };
};

// PUT /api/prescriptions/appointment/:appointmentId  (doctor only)
// Create a draft, or update the existing draft
export const saveDraftPrescription = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    if (typeof appointmentId !== 'string' || !OBJECT_ID_RE.test(appointmentId)) {
      return res.status(400).json({ message: 'Invalid appointment id' });
    }

    const body = req.body ?? {};
    const { clean, error } = validateMedicines(body.medicines);
    if (error) {
      return res.status(400).json({ message: error });
    }

    // Doctor profile always comes from the logged-in user
    const doctor = await Doctor.findOne({ user: req.user._id });
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' });
    }

    // Only this doctor's own appointment (others get 404, no info leak)
    const appointment = await Appointment.findOne({ _id: appointmentId, doctor: doctor._id });
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }
    if (appointment.status !== 'completed') {
      return res.status(409).json({
        message: `Appointment is ${appointment.status}, prescription only for completed appointments`,
      });
    }

    let prescription = await Prescription.findOne({ appointment: appointment._id });

    if (prescription) {
      // Issued prescription cannot be edited
      if (prescription.status === 'issued') {
        return res.status(409).json({ message: 'Prescription already issued, cannot edit' });
      }
      prescription.medicines = clean;
      await prescription.save();
      return res.status(200).json({ message: 'Draft updated', prescription });
    }

    prescription = await Prescription.create({
      appointment: appointment._id,
      doctor: doctor._id,
      patient: appointment.patient,
      medicines: clean,
    });
    return res.status(201).json({ message: 'Draft created', prescription });
  } catch (err) {
    // Two requests created the draft at the same time (unique index)
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Prescription already exists, please retry' });
    }
    console.error('saveDraftPrescription error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};