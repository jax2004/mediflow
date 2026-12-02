import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { saveDraftPrescription } from '../controllers/prescriptionController.js';
const router = Router();

// Doctor routes
router.put('/appointment/:appointmentId', protect, authorize('doctor'), saveDraftPrescription);

export default router;