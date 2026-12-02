import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import {
  saveDraftPrescription,
  getPrescriptionPreview,
  issuePrescription,
} from '../controllers/prescriptionController.js';

const router = Router();

// Doctor routes
router.put('/appointment/:appointmentId', protect, authorize('doctor'), saveDraftPrescription);
router.get('/appointment/:appointmentId', protect, authorize('doctor'), getPrescriptionPreview);
router.post('/appointment/:appointmentId/issue', protect, authorize('doctor'), issuePrescription);

export default router;