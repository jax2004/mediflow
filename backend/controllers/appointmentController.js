import Doctor from '../models/Doctor.js';
import SlotLock from '../models/SlotLock.js';
import Appointment from '../models/Appointment.js';
import {
  generateSlots, isValidDateString, todayIST, addDaysToDateString, MAX_ADVANCE_DAYS,
} from '../utils/slotUtils.js';

const LOCK_MINUTES = 5;
const MODES = ['online', 'offline'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

const formatLock = (lock, slot) => ({
  id: lock._id,
  doctorId: lock.doctor,
  date: lock.date,
  startTime: slot.startTime,
  endTime: slot.endTime,
  startAt: lock.startAt,
  endAt: lock.endAt,
  mode: lock.mode,
  status: lock.status,
  expiresAt: lock.expiresAt,
});

// POST /api/appointments/lock  (patient only)
export const lockSlot = async (req, res) => {
  try {
    const { doctorId, date, startTime, mode } = req.body ?? {};

    // typeof string check: {"$ne": null} jaise object se NoSQL injection nahi chalega
    if (typeof doctorId !== 'string' || !OBJECT_ID_RE.test(doctorId)) {
      return res.status(400).json({ message: 'Valid doctorId required' });
    }
    if (!isValidDateString(date)) {
      return res.status(400).json({ message: 'date required in YYYY-MM-DD format' });
    }
    if (typeof startTime !== 'string' || !TIME_RE.test(startTime)) {
      return res.status(400).json({ message: 'startTime required in HH:MM format' });
    }
    if (!MODES.includes(mode)) {
      return res.status(400).json({ message: 'mode must be online or offline' });
    }

    const today = todayIST();
    if (date < today) {
      return res.status(400).json({ message: 'Past date not allowed' });
    }
    if (date > addDaysToDateString(today, MAX_ADVANCE_DAYS)) {
      return res
        .status(400)
        .json({ message: `Date can be at most ${MAX_ADVANCE_DAYS} days ahead` });
    }

    const doctor = await Doctor.findOne({ _id: doctorId, verificationStatus: 'approved' }).select(
      'availability slotDurationMins consultationModes'
    );
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }
    if (!doctor.consultationModes.includes(mode)) {
      return res.status(400).json({ message: `Doctor does not offer ${mode} consultation` });
    }

    // slot sach mein doctor ki availability se bana hona chahiye (guzra hua bhi hat jata hai)
    const slot = generateSlots(doctor, date).find((s) => s.startTime === startTime);
    if (!slot) {
      return res.status(400).json({ message: 'Slot not available' });
    }
    const startAt = new Date(slot.startAt);
    const endAt = new Date(startAt.getTime() + doctor.slotDurationMins * 60000);

    // pehle se confirmed appointment?
    const booked = await Appointment.exists({ doctor: doctor._id, startAt, status: 'confirmed' });
    if (booked) {
      return res.status(409).json({ message: 'Slot already booked' });
    }

    // purane expire ho chuke locks ko "expired" karo. Unique index status:'active' par hai,
    // isliye expire hua par active likha lock naye lock ko rok dega.
    const now = new Date();
    await SlotLock.updateMany(
      { doctor: doctor._id, startAt, status: 'active', expiresAt: { $lte: now } },
      { $set: { status: 'expired' } }
    );

    let lock;
    try {
      lock = await SlotLock.create({
        doctor: doctor._id,
        patient: req.user._id,
        date,
        startAt,
        endAt,
        mode,
        expiresAt: new Date(now.getTime() + LOCK_MINUTES * 60000),
      });
    } catch (err) {
      if (err.code === 11000) {
        const existing = await SlotLock.findOne({ doctor: doctor._id, startAt, status: 'active' });
        if (existing && existing.patient.equals(req.user._id)) {
          return res
            .status(200)
            .json({ message: 'You already hold this slot', lock: formatLock(existing, slot) });
        }
        return res
          .status(409)
          .json({ message: 'Slot is being booked by another patient. Try again later.' });
      }
      throw err;
    }

    // ek patient ek time par ek hi slot hold kare (lock hoarding rokne ke liye)
    await SlotLock.updateMany(
      { patient: req.user._id, status: 'active', _id: { $ne: lock._id } },
      { $set: { status: 'released' } }
    );

    res.status(201).json({
      message: `Slot locked for ${LOCK_MINUTES} minutes`,
      lock: formatLock(lock, slot),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

const hhmmIST = (d) =>
  new Date(d.getTime() + 330 * 60 * 1000).toISOString().substring(11, 16);
// POST /api/appointments/book  (patient only)
export const bookAppointment = async (req, res) => {
  try {
    const { lockId } = req.body ?? {};

    // 1. Validation (injection block)
    if (typeof lockId !== 'string' || !/^[0-9a-fA-F]{24}$/.test(lockId)) {
      return res.status(400).json({ message: 'Valid lockId is required' });
    }

    // 2. Lock usi patient ka hona chahiye (alag patient ko 404, info leak nahi)
    const lock = await SlotLock.findById(lockId);
    if (!lock || lock.patient.toString() !== req.user._id.toString()) {
      return res.status(404).json({ message: 'Lock not found' });
    }

    // 3. Lock ki status check
    if (lock.status === 'booked') {
      return res.status(409).json({ message: 'This lock is already booked' });
    }
    if (lock.status !== 'active') {
      return res.status(409).json({ message: 'Lock is no longer active' });
    }
    if (lock.expiresAt <= new Date()) {
      lock.status = 'expired';
      await lock.save();
      return res.status(409).json({ message: 'Lock has expired, please select the slot again' });
    }

    // 4. Doctor abhi bhi approved hona chahiye
    const doctor = await Doctor.findById(lock.doctor);
    if (!doctor || doctor.verificationStatus !== 'approved') {
      return res.status(404).json({ message: 'Doctor not available' });
    }

    // 5. Appointment create (fees doctor profile se, frontend se nahi)
    let appointment;
    try {
      appointment = await Appointment.create({
        patient: lock.patient,
        doctor: lock.doctor,
        date: lock.date,
        startTime: hhmmIST(lock.startAt),
        endTime: hhmmIST(lock.endAt),
        startAt: lock.startAt,
        endAt: lock.endAt,
        mode: lock.mode,
        fees: doctor.fees,
      });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: 'Slot already booked' });
      }
      throw err;
    }

    // 6. Lock ko booked mark karo
    lock.status = 'booked';
    await lock.save();

    return res.status(201).json({
      message: 'Appointment booked successfully',
      appointment: {
        id: appointment._id,
        doctorId: appointment.doctor,
        date: appointment.date,
        startTime: appointment.startTime,
        endTime: appointment.endTime,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        mode: appointment.mode,
        fees: appointment.fees,
        status: appointment.status,
        paymentStatus: appointment.paymentStatus,
      },
    });
  } catch (error) {
    console.error('bookAppointment error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};
// GET /api/appointments/my?type=upcoming|past|all&page=&limit=  (patient only)
export const getMyAppointments = async (req, res) => {
  try {
    const { type = 'upcoming', page, limit } = req.query;

    if (typeof type !== 'string' || !['upcoming', 'past', 'all'].includes(type)) {
      return res.status(400).json({ message: 'type must be upcoming, past or all' });
    }

    const now = new Date();
    const filter = { patient: req.user._id }; // sirf apni appointments
    let sort = { startAt: -1 };

    if (type === 'upcoming') {
      filter.status = 'confirmed';
      filter.endAt = { $gt: now };
      sort = { startAt: 1 };
    } else if (type === 'past') {
      filter.$or = [{ status: { $ne: 'confirmed' } }, { endAt: { $lte: now } }];
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);

    const total = await Appointment.countDocuments(filter);
    const items = await Appointment.find(filter)
      .sort(sort)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate({
        path: 'doctor',
        select: 'specialization clinic user',
        populate: { path: 'user', select: 'name' },
      });

    const appointments = items.map((a) => ({
      id: a._id,
      doctor: {
        id: a.doctor?._id,
        name: a.doctor?.user?.name,
        specialization: a.doctor?.specialization,
        clinic: a.doctor?.clinic,
      },
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime,
      startAt: a.startAt,
      endAt: a.endAt,
      mode: a.mode,
      fees: a.fees,
      status: a.status,
      paymentStatus: a.paymentStatus,
    }));

    return res.json({ type, total, page: pageNum, limit: limitNum, appointments });
  } catch (error) {
    console.error('getMyAppointments error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};


// GET /api/appointments/doctor?type=upcoming|past|all&date=&page=&limit=  (doctor only)
export const getDoctorAppointments = async (req, res) => {
  try {
    const { type = 'upcoming', date, page, limit } = req.query;

    if (typeof type !== 'string' || !['upcoming', 'past', 'all'].includes(type)) {
      return res.status(400).json({ message: 'type must be upcoming, past or all' });
    }
    if (date !== undefined && !isValidDateString(date)) {
      return res.status(400).json({ message: 'date must be in YYYY-MM-DD format' });
    }

    // doctor profile logged-in user se, id kabhi request se nahi
    const doctor = await Doctor.findOne({ user: req.user._id }).select('_id');
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' });
    }

    const now = new Date();
    const filter = { doctor: doctor._id };
    let sort = { startAt: -1 };

    if (type === 'upcoming') {
      filter.status = 'confirmed';
      filter.endAt = { $gt: now };
      sort = { startAt: 1 };
    } else if (type === 'past') {
      filter.$or = [{ status: { $ne: 'confirmed' } }, { endAt: { $lte: now } }];
    }
    if (date !== undefined) filter.date = date;

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 50);

    const total = await Appointment.countDocuments(filter);
    const items = await Appointment.find(filter)
      .sort(sort)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('patient', 'name phone');

    const appointments = items.map((a) => ({
      id: a._id,
      patient: {
        id: a.patient?._id,
        name: a.patient?.name,
        phone: a.patient?.phone,
      },
      date: a.date,
      startTime: a.startTime,
      endTime: a.endTime,
      startAt: a.startAt,
      endAt: a.endAt,
      mode: a.mode,
      fees: a.fees,
      status: a.status,
      paymentStatus: a.paymentStatus,
    }));

    return res.json({ type, total, page: pageNum, limit: limitNum, appointments });
  } catch (error) {
    console.error('getDoctorAppointments error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};



// PATCH /api/appointments/:id/complete  (doctor only)
export const markAppointmentCompleted = async (req, res) => {
  try {
    const { id } = req.params;

    // Check id format first (blocks bad input)
    if (typeof id !== 'string' || !OBJECT_ID_RE.test(id)) {
      return res.status(400).json({ message: 'Valid appointment id required' });
    }

    // Get the doctor profile from the logged-in user, never from the request
    const doctor = await Doctor.findOne({ user: req.user._id }).select('_id');
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' });
    }

    // Only this doctor's own appointment. Others get 404 (no info leak)
    const appointment = await Appointment.findOne({ _id: id, doctor: doctor._id });
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Only a confirmed appointment can be completed
    if (appointment.status !== 'confirmed') {
      return res
        .status(409)
        .json({ message: `Appointment is already ${appointment.status}` });
    }

    // Cannot complete before the appointment time starts
    if (appointment.startAt > new Date()) {
      return res.status(400).json({ message: 'Appointment has not started yet' });
    }

    // Update only if it is still confirmed (safe if two requests come together)
    const updated = await Appointment.findOneAndUpdate(
      { _id: appointment._id, status: 'confirmed' },
      { $set: { status: 'completed' } },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: 'Appointment status changed, please refresh' });
    }

    return res.json({
      message: 'Appointment marked as completed',
      appointment: {
        id: updated._id,
        date: updated.date,
        startTime: updated.startTime,
        endTime: updated.endTime,
        mode: updated.mode,
        status: updated.status,
        paymentStatus: updated.paymentStatus,
      },
    });
  } catch (error) {
    console.error('markAppointmentCompleted error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};



// PATCH /api/appointments/:id/cancel  (patient or doctor)
export const cancelAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const { cancelReason } = req.body ?? {};

    // Check id format first (blocks bad input)
    if (typeof id !== 'string' || !OBJECT_ID_RE.test(id)) {
      return res.status(400).json({ message: 'Valid appointment id required' });
    }

    // Reason is optional, but if given it must be a short string
    let reason;
    if (cancelReason !== undefined) {
      if (typeof cancelReason !== 'string' || cancelReason.trim().length > 200) {
        return res
          .status(400)
          .json({ message: 'cancelReason must be a string up to 200 characters' });
      }
      reason = cancelReason.trim();
    }

    // Build a filter so a user can only touch their own appointment
    const filter = { _id: id };
    if (req.user.role === 'patient') {
      filter.patient = req.user._id;
    } else {
      // Doctor: get the profile from the logged-in user, never from the request
      const doctor = await Doctor.findOne({ user: req.user._id }).select('_id');
      if (!doctor) {
        return res.status(404).json({ message: 'Doctor profile not found' });
      }
      filter.doctor = doctor._id;
    }

    // Not found or not theirs: same 404 (no info leak)
    const appointment = await Appointment.findOne(filter);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    // Only a confirmed appointment can be cancelled
    if (appointment.status !== 'confirmed') {
      return res
        .status(409)
        .json({ message: `Appointment is already ${appointment.status}` });
    }

    // Cannot cancel after the appointment time has started
    if (appointment.startAt <= new Date()) {
      return res.status(400).json({ message: 'Appointment has already started' });
    }

    // Update only if it is still confirmed (safe if two requests come together)
    const updated = await Appointment.findOneAndUpdate(
      { _id: appointment._id, status: 'confirmed' },
      {
        $set: {
          status: 'cancelled',
          cancelledBy: req.user._id,
          cancelReason: reason,
          cancelledAt: new Date(),
        },
      },
      { new: true }
    );
    if (!updated) {
      return res.status(409).json({ message: 'Appointment status changed, please refresh' });
    }

    return res.json({
      message: 'Appointment cancelled',
      appointment: {
        id: updated._id,
        date: updated.date,
        startTime: updated.startTime,
        endTime: updated.endTime,
        mode: updated.mode,
        status: updated.status,
        paymentStatus: updated.paymentStatus,
        cancelReason: updated.cancelReason,
        cancelledAt: updated.cancelledAt,
      },
    });
  } catch (error) {
    console.error('cancelAppointment error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};