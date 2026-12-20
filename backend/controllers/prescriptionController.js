import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import Prescription, { DOSAGES, TIMINGS, TEST_URGENCIES } from '../models/Prescription.js';
import { sendPrescriptionPdf } from '../utils/prescriptionPdf.js';
import { buildMedicineLinks } from '../utils/medicineLinks.js';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i; // 24-hex id check
const MAX_MEDICINES = 10;
const MAX_TESTS = 10;
const MAX_DIAGNOSIS = 500;
const MAX_ADVICE = 1000;
const MAX_FOLLOW_UP = 200;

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

// Optional text field: missing -> '' ; otherwise must be a string up to max characters
const validateText = (value, field, max) => {
  if (value === undefined || value === null) return { clean: '' };
  if (typeof value !== 'string' || value.trim().length > max) {
    return { error: `${field} must be a string up to ${max} characters` };
  }
  return { clean: value.trim() };
};

// Optional tests array: missing -> [] ; otherwise check every row
const validateTests = (tests) => {
  if (tests === undefined || tests === null) return { clean: [] };
  if (!Array.isArray(tests) || tests.length > MAX_TESTS) {
    return { error: `tests must be an array of up to ${MAX_TESTS} items` };
  }

  const clean = [];
  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    const row = `tests[${i}]`;

    if (typeof t !== 'object' || t === null || Array.isArray(t)) {
      return { error: `${row} must be an object` };
    }
    if (typeof t.name !== 'string' || t.name.trim().length < 1 || t.name.trim().length > 100) {
      return { error: `${row}.name must be a string of 1 to 100 characters` };
    }
    if (
      t.instruction !== undefined &&
      t.instruction !== null &&
      (typeof t.instruction !== 'string' || t.instruction.trim().length > 200)
    ) {
      return { error: `${row}.instruction must be a string up to 200 characters` };
    }
    if (t.urgency !== undefined && (typeof t.urgency !== 'string' || !TEST_URGENCIES.includes(t.urgency))) {
      return { error: `${row}.urgency must be one of: ${TEST_URGENCIES.join(', ')}` };
    }

    clean.push({
      name: t.name.trim(),
      instruction: t.instruction ? t.instruction.trim() : '',
      urgency: t.urgency || 'routine',
    });
  }
  return { clean };
};

// Validate the whole body of the draft request.
// Returns { fields } (clean values) or { error }.
const validateDraftBody = (body) => {
  const med = validateMedicines(body.medicines);
  if (med.error) return { error: med.error };

  const diagnosis = validateText(body.diagnosis, 'diagnosis', MAX_DIAGNOSIS);
  if (diagnosis.error) return { error: diagnosis.error };

  const tests = validateTests(body.tests);
  if (tests.error) return { error: tests.error };

  const advice = validateText(body.advice, 'advice', MAX_ADVICE);
  if (advice.error) return { error: advice.error };

  const followUp = validateText(body.followUp, 'followUp', MAX_FOLLOW_UP);
  if (followUp.error) return { error: followUp.error };

  return {
    fields: {
      medicines: med.clean,
      diagnosis: diagnosis.clean,
      tests: tests.clean,
      advice: advice.clean,
      followUp: followUp.clean,
    },
  };
};

// Doctor block used in patient view and PDF (registration number is required on prescriptions)
const buildDoctorInfo = (doctorDoc, name) => ({
  name: name ?? '',
  specialization: doctorDoc?.specialization ?? '',
  qualification: doctorDoc?.qualification ?? '',
  registrationNumber: doctorDoc?.registrationNumber ?? '',
  councilName: doctorDoc?.councilName ?? '',
});

// PUT /api/prescriptions/appointment/:appointmentId  (doctor only)
// Create a draft, or update the existing draft.
// PUT replaces everything: a field that is not sent becomes empty.
export const saveDraftPrescription = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    if (typeof appointmentId !== 'string' || !OBJECT_ID_RE.test(appointmentId)) {
      return res.status(400).json({ message: 'Invalid appointment id' });
    }

    const body = req.body ?? {};
    const { fields, error } = validateDraftBody(body);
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
      prescription.medicines = fields.medicines;
      prescription.diagnosis = fields.diagnosis;
      prescription.tests = fields.tests;
      prescription.advice = fields.advice;
      prescription.followUp = fields.followUp;
      await prescription.save();
      return res.status(200).json({ message: 'Draft updated', prescription });
    }

    prescription = await Prescription.create({
      appointment: appointment._id,
      doctor: doctor._id,
      patient: appointment.patient,
      ...fields,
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

// Shared checks for preview and issue:
// valid id, doctor profile exists, appointment belongs to this doctor.
// Returns { doctor, appointment } or { status, message } on error.
const loadOwnAppointment = async (req) => {
  const { appointmentId } = req.params;
  if (typeof appointmentId !== 'string' || !OBJECT_ID_RE.test(appointmentId)) {
    return { status: 400, message: 'Invalid appointment id' };
  }

  // Doctor profile always comes from the logged-in user
  const doctor = await Doctor.findOne({ user: req.user._id });
  if (!doctor) {
    return { status: 404, message: 'Doctor profile not found' };
  }

  // Only this doctor's own appointment (others get 404, no info leak)
  const appointment = await Appointment.findOne({ _id: appointmentId, doctor: doctor._id })
    .populate('patient', 'name');
  if (!appointment) {
    return { status: 404, message: 'Appointment not found' };
  }

  return { doctor, appointment };
};

// GET /api/prescriptions/appointment/:appointmentId  (doctor only)
// Preview the prescription (draft or issued) with basic appointment info
export const getPrescriptionPreview = async (req, res) => {
  try {
    const result = await loadOwnAppointment(req);
    if (result.status) {
      return res.status(result.status).json({ message: result.message });
    }
    const { doctor, appointment } = result;

    const prescription = await Prescription.findOne({
      appointment: appointment._id,
      doctor: doctor._id,
    });
    if (!prescription) {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    // Small info block, useful later for the PDF
    return res.status(200).json({
      prescription,
      appointment: {
        _id: appointment._id,
        date: appointment.date,
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        mode: appointment.mode,
        status: appointment.status,
      },
      patient: { name: appointment.patient?.name ?? '' },
      doctor: { name: req.user.name, specialization: doctor.specialization },
    });
  } catch (err) {
    console.error('getPrescriptionPreview error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// POST /api/prescriptions/appointment/:appointmentId/issue  (doctor only)
// Change draft -> issued. After this, editing is blocked.
export const issuePrescription = async (req, res) => {
  try {
    const result = await loadOwnAppointment(req);
    if (result.status) {
      return res.status(result.status).json({ message: result.message });
    }
    const { doctor, appointment } = result;

    // Atomic: only a draft can become issued (safe if two requests come together)
    const prescription = await Prescription.findOneAndUpdate(
      { appointment: appointment._id, doctor: doctor._id, status: 'draft' },
      { $set: { status: 'issued', issuedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!prescription) {
      // Find out why: no prescription, or already issued
      const existing = await Prescription.findOne({
        appointment: appointment._id,
        doctor: doctor._id,
      });
      if (!existing) {
        return res.status(404).json({ message: 'No prescription yet' });
      }
      return res.status(409).json({ message: 'Prescription already issued' });
    }

    return res.status(200).json({ message: 'Prescription issued', prescription });
  } catch (err) {
    console.error('issuePrescription error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Populate options: doctor's details + doctor's name (name lives on User)
const DOCTOR_POPULATE = {
  path: 'doctor',
  select: 'specialization qualification registrationNumber councilName user',
  populate: { path: 'user', select: 'name' },
};

// GET /api/prescriptions/my/appointment/:appointmentId  (patient only)
// Patient sees an ISSUED prescription of their own completed appointment
export const getMyPrescriptionByAppointment = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    if (typeof appointmentId !== 'string' || !OBJECT_ID_RE.test(appointmentId)) {
      return res.status(400).json({ message: 'Invalid appointment id' });
    }

    // Only the logged-in patient's own appointment (others get 404)
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      patient: req.user._id,
    }).populate(DOCTOR_POPULATE);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Not completed -> nothing to show (same message, no extra info)
    if (appointment.status !== 'completed') {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    // Draft is hidden from the patient, only issued is shown
    const prescription = await Prescription.findOne({
      appointment: appointment._id,
      patient: req.user._id,
      status: 'issued',
    });
    if (!prescription) {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    return res.status(200).json({
      prescription: {
        _id: prescription._id,
        diagnosis: prescription.diagnosis ?? '',
        medicines: prescription.medicines.map((m) => ({
          name: m.name,
          dosage: m.dosage,
          timing: m.timing,
          durationDays: m.durationDays,
          note: m.note,
          links: buildMedicineLinks(m.name),
        })),
        tests: (prescription.tests ?? []).map((t) => ({
          name: t.name,
          instruction: t.instruction ?? '',
          urgency: t.urgency ?? 'routine',
        })),
        advice: prescription.advice ?? '',
        followUp: prescription.followUp ?? '',
        status: prescription.status,
        issuedAt: prescription.issuedAt,
        version: prescription.version,
      },
      appointment: {
        _id: appointment._id,
        date: appointment.date,
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        mode: appointment.mode,
      },
      doctor: buildDoctorInfo(appointment.doctor, appointment.doctor?.user?.name),
      patient: { name: req.user.name },
    });
  } catch (err) {
    console.error('getMyPrescriptionByAppointment error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// GET /api/prescriptions/my?page=&limit=  (patient only)
// List of the patient's own issued prescriptions, newest first
export const getMyPrescriptions = async (req, res) => {
  try {
    // Safe page/limit: page min 1, limit 1 to 50 (default 10)
    let page = parseInt(req.query.page, 10);
    let limit = parseInt(req.query.limit, 10);
    if (!Number.isInteger(page) || page < 1) page = 1;
    if (!Number.isInteger(limit) || limit < 1) limit = 10;
    if (limit > 50) limit = 50;

    const filter = { patient: req.user._id, status: 'issued' };

    const [items, total] = await Promise.all([
      Prescription.find(filter)
        .sort({ issuedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('appointment', 'date startTime endTime mode')
        .populate(DOCTOR_POPULATE),
      Prescription.countDocuments(filter),
    ]);

    // Send only what the patient needs
    const prescriptions = items.map((p) => ({
      _id: p._id,
      medicines: p.medicines,
      issuedAt: p.issuedAt,
      version: p.version,
      appointment: p.appointment
        ? {
            _id: p.appointment._id,
            date: p.appointment.date,
            startTime: p.appointment.startTime,
            mode: p.appointment.mode,
          }
        : null,
      doctor: {
        name: p.doctor?.user?.name ?? '',
        specialization: p.doctor?.specialization ?? '',
      },
    }));

    return res.status(200).json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      prescriptions,
    });
  } catch (err) {
    console.error('getMyPrescriptions error:', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// GET /api/prescriptions/my/appointment/:appointmentId/pdf  (patient only)
// Download the PDF of an ISSUED prescription of the patient's own completed appointment
export const downloadMyPrescriptionPdf = async (req, res) => {
  try {
    const { appointmentId } = req.params;
    if (typeof appointmentId !== 'string' || !OBJECT_ID_RE.test(appointmentId)) {
      return res.status(400).json({ message: 'Invalid appointment id' });
    }

    // Only the logged-in patient's own appointment (others get 404)
    const appointment = await Appointment.findOne({
      _id: appointmentId,
      patient: req.user._id,
    }).populate(DOCTOR_POPULATE);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }
    if (appointment.status !== 'completed') {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    // Draft is hidden from the patient, only issued
    const prescription = await Prescription.findOne({
      appointment: appointment._id,
      patient: req.user._id,
      status: 'issued',
    });
    if (!prescription) {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    return sendPrescriptionPdf(res, {
      prescription,
      appointment,
      doctor: buildDoctorInfo(appointment.doctor, appointment.doctor?.user?.name),
      patient: { name: req.user.name },
    });
  } catch (err) {
    console.error('downloadMyPrescriptionPdf error:', err);
    if (res.headersSent) return res.end();
    return res.status(500).json({ message: 'Server error' });
  }
};

// GET /api/prescriptions/appointment/:appointmentId/pdf  (doctor only)
// Download the PDF of an ISSUED prescription (draft gets 404)
export const downloadPrescriptionPdf = async (req, res) => {
  try {
    const result = await loadOwnAppointment(req);
    if (result.status) {
      return res.status(result.status).json({ message: result.message });
    }
    const { doctor, appointment } = result;

    const prescription = await Prescription.findOne({
      appointment: appointment._id,
      doctor: doctor._id,
      status: 'issued',
    });
    if (!prescription) {
      return res.status(404).json({ message: 'No prescription yet' });
    }

    return sendPrescriptionPdf(res, {
      prescription,
      appointment,
      doctor: buildDoctorInfo(doctor, req.user.name),
      patient: { name: appointment.patient?.name ?? '' },
    });
  } catch (err) {
    console.error('downloadPrescriptionPdf error:', err);
    if (res.headersSent) return res.end();
    return res.status(500).json({ message: 'Server error' });
  }
};