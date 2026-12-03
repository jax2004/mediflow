import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import {
  saveDraftPrescription,
  getPrescriptionPreview,
  issuePrescription,
  getMyPrescriptions,
  getMyPrescriptionByAppointment,
  downloadMyPrescriptionPdf,
  downloadPrescriptionPdf,
} from '../controllers/prescriptionController.js';

const router = Router();

// Patient routes
router.get('/my', protect, authorize('patient'), getMyPrescriptions);
router.get('/my/appointment/:appointmentId', protect, authorize('patient'), getMyPrescriptionByAppointment);
router.get('/my/appointment/:appointmentId/pdf', protect, authorize('patient'), downloadMyPrescriptionPdf);

// Doctor routes
router.put('/appointment/:appointmentId', protect, authorize('doctor'), saveDraftPrescription);
router.get('/appointment/:appointmentId', protect, authorize('doctor'), getPrescriptionPreview);
router.get('/appointment/:appointmentId/pdf', protect, authorize('doctor'), downloadPrescriptionPdf);
router.post('/appointment/:appointmentId/issue', protect, authorize('doctor'), issuePrescription);

export default router;