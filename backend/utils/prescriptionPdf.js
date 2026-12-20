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

  const bottomLimit = doc.page.height - MARGIN - 10;

  // Start a new page if less than `height` points are left
  const needSpace = (height) => {
    if (doc.y + height > bottomLimit) {
      doc.addPage();
      doc.x = MARGIN;
      doc.y = MARGIN;
    }
  };

  // Heading + paragraph (used for diagnosis, advice, follow-up)
  const textSection = (title, text) => {
    if (!text) return;
    needSpace(Math.min(doc.heightOfString(text, { width: WIDTH }), 80) + 30);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#000000').text(title, MARGIN, doc.y, { width: WIDTH });
    doc.moveDown(0.3);
    doc.font('Helvetica').fontSize(10).text(text, MARGIN, doc.y, { width: WIDTH });
    doc.moveDown(0.8);
  };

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
  if (doctor.qualification) {
    infoRow('Qualification:', doctor.qualification);
  }
  // Registration number must appear on every prescription (shown when the doctor has added it)
  if (doctor.registrationNumber) {
    const council = doctor.councilName ? ` (${doctor.councilName})` : '';
    infoRow('Reg. No.:', `${doctor.registrationNumber}${council}`);
  }
  infoRow('Patient:', patient.name || '-');
  infoRow(
    'Appointment:',
    `${formatDay(appointment.date)}, ${appointment.startTime}-${appointment.endTime} (${appointment.mode})`
  );
  infoRow('Issued on:', formatIST(prescription.issuedAt));

  // ---- Diagnosis ----
  doc.moveDown(0.5);
  textSection('Diagnosis', prescription.diagnosis);

  // ---- Medicines table ----
  let y = doc.y + 10;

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

  // Continue below the table with normal text flow
  doc.x = MARGIN;
  doc.y = y + 16;

  // ---- Tests ----
  // Older prescriptions have no tests field: nothing is printed for them
  const tests = prescription.tests || [];
  if (tests.length > 0) {
    needSpace(60);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#000000').text('Tests advised', MARGIN, doc.y, { width: WIDTH });
    doc.moveDown(0.3);
    tests.forEach((t, i) => {
      needSpace(36);
      const urgent = t.urgency === 'urgent' ? ' (Urgent)' : '';
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#000000').text(`${i + 1}. ${t.name}${urgent}`, MARGIN, doc.y, { width: WIDTH });
      if (t.instruction) {
        doc.font('Helvetica').fontSize(10).fillColor('#333333').text(`Instruction: ${t.instruction}`, MARGIN + 14, doc.y, {
          width: WIDTH - 14,
        });
      }
      doc.moveDown(0.4);
    });
    doc.moveDown(0.4);
  }

  // ---- Advice and follow-up ----
  textSection('Advice', prescription.advice);
  textSection('Follow-up', prescription.followUp);

  // ---- Footer ----
  needSpace(50);
  doc
    .font('Helvetica-Oblique')
    .fontSize(9)
    .fillColor('#555555')
    .text('Digitally issued by MediFlow', MARGIN, doc.y + 10, { width: WIDTH, align: 'center' });

  doc.end();
};