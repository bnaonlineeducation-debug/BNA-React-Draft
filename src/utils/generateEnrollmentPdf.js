import { jsPDF } from 'jspdf';

const PROGRAM_LABELS = {
  'computer-science': 'Computer Science',
  biology: 'Biology',
  'science-general': 'Science General',
  'pre-engineering': 'Pre Engineering',
  mdcat: 'MDCAT',
};

export function generateEnrollmentPdf(record) {
  const { applicationId, submittedAt, data } = record;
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
  doc.setFontSize(18);
  doc.text('BRILLIANCE NEXUS ACADEMY (BNA)', margin, 34);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 232, 240);
  doc.text('9-Step Student Enrollment Application Slip • Academic Year 2026–27', margin, 52);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(250, 204, 21);
  doc.text(`APP ID: ${applicationId}`, pageWidth - margin, 34, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(255, 255, 255);
  doc.text(`Submitted: ${submittedAt}`, pageWidth - margin, 50, { align: 'right' });

  y = 106;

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

  function addKeyValueRows(rows) {
    doc.setFontSize(9);
    rows.forEach(([label, value]) => {
      const displayVal =
        value === undefined || value === null || String(value).trim() === ''
          ? '—'
          : String(value);

      const wrappedVal = doc.splitTextToSize(displayVal, contentWidth - 175);
      const rowHeight = Math.max(18, wrappedVal.length * 13 + 4);
      ensureSpace(rowHeight + 4);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(`${label}:`, margin + 8, y + 11);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(wrappedVal, margin + 175, y + 11);

      doc.setDrawColor(241, 245, 249);
      doc.line(margin + 6, y + rowHeight, pageWidth - margin - 6, y + rowHeight);

      y += rowHeight + 2;
    });
    y += 8;
  }

  // Step 01
  addSectionHeader('01', 'Student Information');
  addKeyValueRows([
    ['Full Name of Student', data.fullName],
    ['Father / Guardian Name', data.fatherGuardianName],
    ['Date of Birth', data.dob],
    ['Gender', data.gender],
    ['Uploaded Photo', data.photoName],
  ]);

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
    ['Program / Course', PROGRAM_LABELS[data.program] || data.program],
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
  addSectionHeader('08', 'Documents (If Required)');
  addKeyValueRows([
    ['Academic Result', data.docResultName],
    ['Student Photograph', data.docPhotoName],
    ['CNIC / B-Form', data.docIdName],
  ]);

  // Step 09
  addSectionHeader('09', 'Declaration');
  addKeyValueRows([
    [
      'Accuracy Declaration',
      data.declared
        ? 'Confirmed — Information is accurate to the best of my knowledge.'
        : 'Not Confirmed',
    ],
    ['Review Workflow', 'Saved locally for now -> Admin Panel & Database next -> BNA ID on approval'],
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

  doc.save(`${applicationId}-enrollment-slip.pdf`);
}