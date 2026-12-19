import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import NotFound from './pages/NotFound';
import Doctors from './pages/Doctors';
import DoctorDetail from './pages/DoctorDetail';
import Booking from './pages/Booking';
import MyAppointments from './pages/MyAppointments';
import Prescriptions from './pages/Prescriptions';
import PrescriptionDetail from './pages/PrescriptionDetail';
import DoctorProfile from './pages/DoctorProfile';
import DoctorAppointments from './pages/DoctorAppointments';
import DoctorPrescription from './pages/DoctorPrescription';
import AdminDoctors from './pages/AdminDoctors';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/doctors" element={<Doctors />} />
        <Route path="/doctors/:id" element={<DoctorDetail />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* logged-in pages */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />} />
        </Route>

        {/* patient only */}
        <Route element={<ProtectedRoute roles={['patient']} />}>
          <Route path="/book" element={<Booking />} />
          <Route path="/appointments" element={<MyAppointments />} />
          <Route path="/prescriptions" element={<Prescriptions />} />
          <Route path="/prescriptions/:appointmentId" element={<PrescriptionDetail />} />
        </Route>

        {/* doctor only */}
        <Route element={<ProtectedRoute roles={['doctor']} />}>
          <Route path="/doctor/profile" element={<DoctorProfile />} />
          <Route path="/doctor/appointments" element={<DoctorAppointments />} />
          <Route path="/doctor/prescription/:appointmentId" element={<DoctorPrescription />} />
        </Route>
        {/* admin only */}
        <Route element={<ProtectedRoute roles={['admin']} />}>
          <Route path="/admin/doctors" element={<AdminDoctors />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}