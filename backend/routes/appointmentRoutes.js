import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { lockSlot, bookAppointment, getMyAppointments, getDoctorAppointments, markAppointmentCompleted } from '../controllers/appointmentController.js';
const router = Router();

//Patient Routes
router.post('/lock', protect, authorize('patient'), lockSlot);
router.post('/book', protect, authorize('patient'), bookAppointment);
router.get('/my', protect, authorize('patient'), getMyAppointments);
//Doctor routes
router.get('/doctor', protect, authorize('doctor'), getDoctorAppointments);
router.patch('/:id/complete', protect, authorize('doctor'), markAppointmentCompleted);

export default router;