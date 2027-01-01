import { jsPDF } from 'jspdf';

const PROGRAM_LABELS = {
  'computer-science': 'Computer Science',
  biology: 'Biology',
  'science-general': 'Science General',
  'pre-engineering': 'Pre Engineering',
  mdcat: 'MDCAT',
};

function detectJsPdfImageFormat(dataUrl) {
  const s = String(dataUrl || '');
  if (s.startsWith('data:image/png')) return 'PNG';
  if (s.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

export function enrollmentRowToPdfRecord(enr) {
  if (!enr) return null;
  const subjectsRaw = enr.subjects_json ?? enr.subject_selection ?? [];
  const selectedSubjects = Array.isArray(subjectsRaw)
    ? subjectsRaw
    : typeof subjectsRaw === 'string' && subjectsRaw.trim()
      ? subjectsRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
  const goalsRaw = enr.learning_goals ?? enr.goals ?? '';
  const goals = Array.isArray(goalsRaw)
    ? goalsRaw
    : typeof goalsRaw === 'string' && goalsRaw.trim()
      ? goalsRaw.split(',').map((g) => g.trim()).filter(Boolean)
      : [];

  const createdRaw = enr.created_at;
  let submittedAt = '—';
  if (createdRaw) {
    const d = new Date(createdRaw);
    submittedAt = Number.isNaN(d.getTime())
      ? String(createdRaw)
      : d.toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
  }

  return {
    applicationId: enr.request_ref || enr.application_no || `ENR-${enr.id || '000'}`,
    submittedAt,
    status: enr.status || 'pending',
    assignedBnaId: enr.assigned_bna_id || enr.bna_id || '',
    data: {
      fullName: enr.full_name || enr.student_name || '',
      fatherGuardianName: enr.father_guardian_name || enr.guardian_name || '',
      dob: String(enr.date_of_birth || enr.dob || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || enr.date_of_birth || enr.dob || '',
      gender: enr.gender || '',
      photoName: enr.student_photo_name || (enr.student_photo_url ? 'Uploaded (Stored Securely)' : ''),
      currentClass: enr.grade || enr.current_class || '',
      schoolCollege: enr.school_college || '',
      board: enr.board || '',
      sscResult: enr.ssc_result || '',
      hsscResult: enr.hssc_result || '',
      program: enr.program || '',
      selectedSubjects,
      heardAbout: enr.heard_about || '',
      studentPhone: enr.whatsapp || enr.student_phone || '',
      parentPhone: enr.guardian_phone || '',
      email: enr.email || '',
      contactCity: enr.city || enr.address_city || '',
      preferredContact: enr.preferred_contact || '',
      residentialAddress: enr.residential_address || '',
      areaTown: enr.area_town || '',
      addressCity: enr.address_city || '',
      guardianName: enr.guardian_name || enr.father_guardian_name || '',
      guardianRelationship: enr.guardian_relationship || '',
      guardianOccupation: enr.guardian_occupation || '',
      guardianContact: enr.guardian_contact || enr.guardian_phone || '',
      goals,
      docResultName: enr.docResultName || (enr.doc_result_name ? `${enr.doc_result_name} (name only; file not uploaded)` : ''),
      docPhotoName: enr.student_photo_url ? 'Attached' : enr.docPhotoName || '',
      docIdName: enr.docIdName || (enr.doc_id_name ? `${enr.doc_id_name} (name only; file not uploaded)` : ''),
      declared: enr.declaration_accepted === undefined || enr.declaration_accepted === null ? null : Boolean(Number(enr.declaration_accepted)),
    },
  };
}

export function createEnrollmentPdfDoc(record, { photoDataUrl = '' } = {}) {
  const { applicationId, submittedAt, status, assignedBnaId, data } = record;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  // Header Banner (BNA Navy + Gold Accent)
  doc.setFillColor(7, 47, 120);
  doc.rect(0, 0, pageWidth, 84, 'F');

  doc.setFillColor(250, 204, 21);
  doc.rect(0, 84, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('BRILLIANCE NEXUS ACADEMY (BNA)', margin, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(226, 232, 240);
  doc.text('Student Enrollment Application Slip • Academic Year 2026–27', margin, 52);
  if (assignedBnaId) {
    doc.setTextColor(187, 247, 208);
    doc.text(`Issued BNA ID: ${assignedBnaId}`, margin, 67);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(250, 204, 21);
  doc.text(`APP ID: ${applicationId}`, pageWidth - margin, 34, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text(`Submitted: ${submittedAt}`, pageWidth - margin, 50, { align: 'right' });
  if (status) {
    doc.text(`Status: ${String(status).toUpperCase()}`, pageWidth - margin, 65, { align: 'right' });
  }

  y = 104;

  // Embed student photo cleanly in the top right of Step 01 when available
  const resolvedPhoto = photoDataUrl || data.photoDataUrl || '';
  const hasEmbeddedPhoto = typeof resolvedPhoto === 'string' && resolvedPhoto.startsWith('data:image/');

  function ensureSpace(neededHeight = 60) {
    if (y + neededHeight > pageHeight - 44) {
      doc.addPage();
      y = 40;
    }
  }

  function addSectionHeader(stepNum, title) {
    ensureSpace(34);
    doc.setFillColor(239, 246, 255);
    doc.roundedRect(margin, y, contentWidth, 24, 5, 5, 'F');

    doc.setFillColor(15, 95, 215);
    doc.roundedRect(margin + 6, y + 4, 26, 16, 4, 4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(stepNum, margin + 19, y + 15, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setTextColor(7, 30, 70);
    doc.text(title.toUpperCase(), margin + 40, y + 15);

    y += 32;
  }

  function addKeyValueRows(rows, { reserveRightWidth = 0 } = {}) {
    const availWidth = contentWidth - reserveRightWidth;
    doc.setFontSize(9);
    rows.forEach(([label, value]) => {
      const displayVal =
        value === undefined || value === null || String(value).trim() === ''
          ? '—'
          : String(value);

      const wrappedVal = doc.splitTextToSize(displayVal, availWidth - 165);
      const rowHeight = Math.max(18, wrappedVal.length * 13 + 4);
      ensureSpace(rowHeight + 4);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(`${label}:`, margin + 8, y + 11);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(wrappedVal, margin + 165, y + 11);

      doc.setDrawColor(241, 245, 249);
      doc.line(margin + 6, y + rowHeight, margin + availWidth - 6, y + rowHeight);

      y += rowHeight + 2;
    });
    y += 8;
  }

  // Step 01 with optional student portrait
  addSectionHeader('01', 'Student Information');
  const photoStartY = y;
  if (hasEmbeddedPhoto) {
    const boxSize = 86;
    const boxX = pageWidth - margin - boxSize - 4;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(boxX, photoStartY, boxSize, boxSize + 14, 6, 6, 'FD');
    try {
      doc.addImage(resolvedPhoto, detectJsPdfImageFormat(resolvedPhoto), boxX + 4, photoStartY + 4, boxSize - 8, boxSize - 8);
    } catch {
      // ignore invalid image data
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('STUDENT PHOTO', boxX + boxSize / 2, photoStartY + boxSize + 7, { align: 'center' });
  }

  addKeyValueRows(
    [
      ['Full Name of Student', data.fullName],
      ['Father / Guardian Name', data.fatherGuardianName],
      ['Date of Birth', data.dob],
      ['Gender', data.gender],
      ['Student Photo', hasEmbeddedPhoto ? 'Attached (see portrait)' : data.photoName || 'Not provided'],
    ],
    { reserveRightWidth: hasEmbeddedPhoto ? 102 : 0 }
  );
  if (hasEmbeddedPhoto && y < photoStartY + 110) {
    y = photoStartY + 110;
  }

  // Step 02
  addSectionHeader('02', 'Academic Information');
  addKeyValueRows([
    ['Current Class', data.currentClass],
    ['School / College', data.schoolCollege],
    ['Board', data.board],
    ['SSC / Grade Result', data.sscResult],
    ['HSSC / Grade Result', data.hsscResult],
  ]);

  // Step 03
  addSectionHeader('03', 'Program / Course Selection');
  addKeyValueRows([
    ['Program / Course', PROGRAM_LABELS[String(data.program || '').toLowerCase()] || data.program],
    [
      'Selected Subjects',
      Array.isArray(data.selectedSubjects) && data.selectedSubjects.length > 0
        ? data.selectedSubjects.join(', ')
        : data.currentClass === 'MDCAT'
          ? 'N/A (MDCAT Track Only)'
          : '—',
    ],
    ['How Heard About BNA', data.heardAbout],
  ]);

  // Step 04
  addSectionHeader('04', 'Contact Information');
  addKeyValueRows([
    ["Student's Phone Number", data.studentPhone],
    ['Parent / Guardian Phone', data.parentPhone],
    ['Email Address', data.email],
    ['Contact City', data.contactCity],
    ['Preferred Contact Method', data.preferredContact],
  ]);

  // Step 05
  addSectionHeader('05', 'Address');
  addKeyValueRows([
    ['Residential Address', data.residentialAddress],
    ['Area / Town', data.areaTown],
    ['City', data.addressCity],
  ]);

  // Step 06
  addSectionHeader('06', 'Parent / Guardian Information');
  addKeyValueRows([
    ['Guardian Name', data.guardianName],
    ['Relationship', data.guardianRelationship],
    ['Occupation', data.guardianOccupation],
    ['Contact Number', data.guardianContact],
  ]);

  // Step 07
  addSectionHeader('07', 'Learning Preferences');
  addKeyValueRows([
    [
      'Goals at BNA',
      Array.isArray(data.goals) && data.goals.length > 0 ? data.goals.join(', ') : '—',
    ],
  ]);

  // Step 08
  addSectionHeader('08', 'Documents & Declaration');
  addKeyValueRows([
    ['Academic Result', data.docResultName],
    ['Student Photograph', hasEmbeddedPhoto ? 'Stored securely in BNA portal' : data.docPhotoName],
    ['CNIC / B-Form', data.docIdName],
    [
      'Accuracy Declaration',
      data.declared
        ? 'Confirmed — Information is accurate to the best of my knowledge.'
        : data.declared === null ? 'Not recorded' : 'Not Confirmed',
    ],
  ]);

  // Footer across all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Brilliance Nexus Academy (BNA) • Application ${applicationId} • Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 18,
      { align: 'center' }
    );
  }

  return { doc, filename: `${applicationId}-enrollment-slip.pdf` };
}

export function generateEnrollmentPdf(record, opts = {}) {
  const { doc, filename } = createEnrollmentPdfDoc(record, opts);
  doc.save(filename);
}

export function buildEnrollmentPdfBlobUrl(enrOrRecord, opts = {}) {
  const record = enrOrRecord?.data ? enrOrRecord : enrollmentRowToPdfRecord(enrOrRecord);
  const { doc, filename } = createEnrollmentPdfDoc(record, opts);
  const blob = doc.output('blob');
  return { url: URL.createObjectURL(blob), filename };
}

export function downloadEnrollmentPdf(enrOrRecord, opts = {}) {
  const record = enrOrRecord?.data ? enrOrRecord : enrollmentRowToPdfRecord(enrOrRecord);
  const { doc, filename } = createEnrollmentPdfDoc(record, opts);
  doc.save(filename);
}