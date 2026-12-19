import api, { errMsg } from '../api/api.js';

const PARTS = ['Morning', 'Afternoon', 'Night'];

// "1-0-1" -> "1-0-1 (Morning, Night)"
export const dosageLabel = (dosage = '') => {
  const names = dosage
    .split('-')
    .map((v, i) => (v === '1' ? PARTS[i] : null))
    .filter(Boolean);
  return names.length ? `${dosage} (${names.join(', ')})` : dosage;
};

export const timingLabel = (timing) => {
  if (timing === 'before_meal') return 'Before meal';
  if (timing === 'after_meal') return 'After meal';
  return timing || '';
};

// issued date in IST, e.g. "25 Nov 2026"
export const issuedOn = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })
    : '';

// The PDF endpoint needs the Bearer token, so a plain link will not work.
// Fetch it as a blob and download it. Throws Error with a readable message.
export const downloadPrescriptionPdf = async (appointmentId, fileName, role = 'patient') => {
  try {
    const path =
      role === 'doctor'
        ? `/prescriptions/appointment/${appointmentId}/pdf`
        : `/prescriptions/my/appointment/${appointmentId}/pdf`;
    const res = await api.get(path, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) {
    let message = 'Could not download the PDF.';
    const data = err.response?.data;
    if (data instanceof Blob) {
      // error body of a blob request is also a blob: read the message from it
      try {
        message = JSON.parse(await data.text()).message || message;
      } catch {
        // keep the default message
      }
    } else if (err.response) {
      message = errMsg(err);
    }
    throw new Error(message);
  }
};