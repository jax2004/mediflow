import PDFDocument from 'pdfkit';

const MARGIN = 40;
// Column widths: #, Medicine, Dosage, Timing, Days, Note (total 515 = A4 width minus margins)
const COLS = [25, 150, 55, 80, 45, 160];
const WIDTH = COLS.reduce((a, b) => a + b, 0);
const HEADERS = ['#', 'Medicine', 'Dosage', 'Timing', 'Days', 'Note'];
const TIMING_LABELS = { before_meal: 'Before meal', after_meal: 'After meal' };

// Date + time in IST, e.g. "3 Dec 2026, 4:30 pm IST"
const formatIST = (value) => {
  if (!value) return '-';
  const text = new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `${text} IST`;
};

// Appointment date is stored as YYYY-MM-DD, show it as it is
const formatDay = (d) => (typeof d === 'string' ? d : new Date(d).toISOString().slice(0, 10));

// Build the PDF and stream it to the response.
// Call this only after all checks pass (headers are sent here).
export const sendPrescriptionPdf = (res, { prescription, appointment, doctor, patient }) => {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    info: { Title: 'Prescription - MediFlow', Author: 'MediFlow' },
  });

  // Safe file name: only digits and dashes from the date
  const safeDate = formatDay(appointment.date).replace(/[^0-9-]/g, '');
  res.status(200);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="prescription-${safeDate}.pdf"`);
  doc.pipe(res);

  // ---- Header ----
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#1a5fb4').text('MediFlow', MARGIN, MARGIN);
  doc.font('Helvetica').fontSize(10).fillColor('#555555').text('Book. Consult. Connect. Care.');
  doc.moveDown(0.5);
  doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + WIDTH, doc.y).lineWidth(1).strokeColor('#1a5fb4').stroke();
  doc.moveDown(1);
  doc.font('Helvetica-Bold').fontSize(14).fillColor('#000000').text('Prescription', MARGIN, doc.y);
  doc.moveDown(0.5);

  // ---- Info block ----
  const infoRow = (label, value) => {
    const y = doc.y;
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000').text(label, MARGIN, y, { width: 90 });
    doc.font('Helvetica').text(value, MARGIN + 90, y, { width: WIDTH - 90 });
    doc.moveDown(0.3);
  };
  const doctorText = doctor.specialization ? `${doctor.name} (${doctor.specialization})` : doctor.name;
  infoRow('Doctor:', doctorText || '-');
  infoRow('Patient:', patient.name || '-');
  infoRow(
    'Appointment:',
    `${formatDay(appointment.date)}, ${appointment.startTime}-${appointment.endTime} (${appointment.mode})`
  );
  infoRow('Issued on:', formatIST(prescription.issuedAt));

  // ---- Medicines table ----
  let y = doc.y + 10;
  const bottomLimit = doc.page.height - MARGIN - 10;

  const drawRow = (cells, isHeader) => {
    doc.font(isHeader ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
    const heights = cells.map((c, i) => doc.heightOfString(c, { width: COLS[i] - 8 }));
    const rowH = Math.max(...heights) + 8;

    // Not enough space: new page, repeat the table header
    if (!isHeader && y + rowH > bottomLimit) {
      doc.addPage();
      y = MARGIN;
      drawRow(HEADERS, true);
      doc.font('Helvetica').fontSize(9);
    }

    if (isHeader) {
      doc.rect(MARGIN, y, WIDTH, rowH).fill('#eeeeee');
    }
    doc.fillColor('#000000');
    let x = MARGIN;
    cells.forEach((c, i) => {
      doc.text(c, x + 4, y + 4, { width: COLS[i] - 8 });
      x += COLS[i];
    });
    doc.moveTo(MARGIN, y + rowH).lineTo(MARGIN + WIDTH, y + rowH).lineWidth(0.5).strokeColor('#cccccc').stroke();
    y += rowH;
  };

  drawRow(HEADERS, true);
  prescription.medicines.forEach((m, i) => {
    drawRow(
      [
        String(i + 1),
        m.name,
        m.dosage,
        TIMING_LABELS[m.timing] ?? m.timing,
        String(m.durationDays),
        m.note || '-',
      ],
      false
    );
  });

  // ---- Footer ----
  if (y + 50 > doc.page.height - MARGIN) {
    doc.addPage();
    y = MARGIN;
  }
  doc
    .font('Helvetica-Oblique')
    .fontSize(9)
    .fillColor('#555555')
    .text('Digitally issued by MediFlow', MARGIN, y + 20, { width: WIDTH, align: 'center' });

  doc.end();
};