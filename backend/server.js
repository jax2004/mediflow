import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import './models/Appointment.js';
import './models/SlotLock.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import prescriptionRoutes from './routes/prescriptionRoutes.js';
import './models/Payment.js';
import paymentRoutes from './routes/paymentRoutes.js';
import { razorpayWebhook } from './controllers/webhookController.js';
dotenv.config();


const app = express();
// Webhook needs the raw body, so it must come before express.json()
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), razorpayWebhook);
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/payments', paymentRoutes);

// Test page for Razorpay checkout, not for production
if (process.env.NODE_ENV !== 'production') {
  const testPage = fileURLToPath(new URL('./dev/checkout-test.html', import.meta.url));
  app.get('/test-checkout', (req, res) => res.sendFile(testPage));
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'MediFlow API' });
});

const PORT = process.env.PORT || 5000;
connectDB().then(() => {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});