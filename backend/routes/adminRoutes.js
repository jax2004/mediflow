import { Router } from 'express';
import { listDoctors, verifyDoctor } from '../controllers/adminController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = Router();

// all routes in this file are for admin only
router.use(protect, authorize('admin'));

router.get('/doctors', listDoctors);
router.patch('/doctors/:id/verify', verifyDoctor);

export default router;