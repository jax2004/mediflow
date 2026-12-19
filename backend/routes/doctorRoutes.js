import { Router } from 'express';
import {
  createMyProfile,
  updateMyProfile,
  getMyProfile,
  searchDoctors,
  getDoctorById,
  getDoctorSlots,
} from '../controllers/doctorController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = Router();

// /me routes are for the doctor role only
router.post('/me', protect, authorize('doctor'), createMyProfile);
router.put('/me', protect, authorize('doctor'), updateMyProfile);
router.get('/me', protect, authorize('doctor'), getMyProfile);
// public routes: must stay BELOW '/me'
// (otherwise "me" would be considered as :id)
router.get('/', searchDoctors);
router.get('/:id', getDoctorById);
router.get('/:id/slots', getDoctorSlots);

export default router;