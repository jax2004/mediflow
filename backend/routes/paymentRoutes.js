import { Router } from 'express';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { createOrder } from '../controllers/paymentController.js';

const router = Router();

router.post('/order', protect, authorize('patient'), createOrder);

export default router;