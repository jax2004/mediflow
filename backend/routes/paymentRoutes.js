import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { createOrder, verifyPayment } from '../controllers/paymentController.js';

const router = Router();

router.post('/order', protect, authorize('patient'), createOrder);
router.post('/verify', protect, authorize('patient'), verifyPayment);

export default router;