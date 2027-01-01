import crypto from 'node:crypto';
import { buildEnrollmentDetails, ENROLLMENT_LEGACY_COLUMNS, ENROLLMENT_FRESH_COLUMNS } from './enrollmentDetails.js';

export function createEnrollmentSubmissionHandler({ hasDb, queryDb, detectEnrollmentsSchema, saveProtectedAttachmentFromDataUrl, sendEnrollmentReceivedEmail, normalizeOrigin, appUrl, resetSchemaCache, getSafeDbErrorCode, safeDbErrorCodes, logger = console }) {
 return async (req,res) => {
  res.set('Cache-Control','private, no-store');
  if (!hasDb()) {
    return res.status(503).json({
      error: 'Database is not connected on the server yet. Your application could not be saved.',
    });
  }

  const body = req.body || {};
  const fullName = String(body.fullName || '').trim().slice(0, 140);
  const fatherGuardianName = String(body.fatherGuardianName || body.guardianName || '')
    .trim()
    .slice(0, 140);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  const whatsapp = String(body.studentPhone || body.whatsapp || body.parentPhone || '')
    .trim()
    .slice(0, 32);
  const schoolCollege = String(body.schoolCollege || '').trim().slice(0, 190);
  const grade = String(body.currentClass || body.grade || '').trim().slice(0, 60);
  const rawProgram = String(body.program || 'AKU-EB Science Group').trim();
  const program = rawProgram.replace(/-/g, ' ').replace(/\s+/g, ' ').slice(0, 120);
  const subjects = Array.isArray(body.selectedSubjects)
    ? body.selectedSubjects.map((s) => String(s || '').trim().slice(0, 80)).filter(Boolean).slice(0, 20)
    : [];

  if (!fullName || !email || !email.includes('@') || !grade) {
    return res.status(400).json({
      error: 'Full name, valid email address, and current class are required.',
    });
  }

  // Validate whitelisted details before any file save or email.
  try { buildEnrollmentDetails(body); } catch (err) { return res.status(400).json({error:err.message}); }

  const requestRef = `BNA-26-${Date.now().toString().slice(-5)}${crypto.randomInt(10, 99)}`;

  try {
    const schema = await detectEnrollmentsSchema();
    let result;
    if (schema === 'missing') {
      return res.status(503).json({
        error: 'The enrollments table has not been imported into the database yet.',
      });
    }

    if (!['fresh','legacy'].includes(schema)) { return res.status(503).json({error:'Enrollment database schema is not ready.'}); }
    const liveColumnNames = new Set((await queryDb('SHOW COLUMNS FROM enrollments')).map(c=>String(c.Field || '').toLowerCase()));
    const requiredColumns = schema === 'legacy' ? ENROLLMENT_LEGACY_COLUMNS : ENROLLMENT_FRESH_COLUMNS;
    if (requiredColumns.some(column=>!liveColumnNames.has(column))) {
      return res.status(503).json({error:'Enrollment database needs its required migration before applications can be saved.'});
    }

    const rawPhotoDataUrl = String(body.photoDataUrl || body.docPhotoDataUrl || '').trim();
    let storedPhotoPath = String(body.photoName || body.docPhotoName || '').slice(0, 500);
    let storedPhotoUrl = '';
    if (rawPhotoDataUrl) {
      const savedPhoto = await saveProtectedAttachmentFromDataUrl({
        prefix: 'enr-photo',
        refValue: requestRef,
        category: 'enrollment-photo',
        dataUrl: rawPhotoDataUrl,
        originalName: body.photoName || body.docPhotoName || `${requestRef}-photo`,
        allowPdf: false,
        maxBytes: 3 * 1024 * 1024,
        uploadedByCode: 'enrollment-form',
      });
      if (savedPhoto.error) {
        return res.status(400).json({ error: savedPhoto.error });
      }
      if (savedPhoto.saved) {
        storedPhotoPath = savedPhoto.url;
        storedPhotoUrl = savedPhoto.url;
      }
    }
    const enrollmentDetails = buildEnrollmentDetails(body, storedPhotoUrl);
    if (schema === 'legacy') {
      result = await queryDb(
        `INSERT INTO enrollments
           (application_no, student_name, father_guardian_name, date_of_birth, gender,
            current_class, school_college, board, ssc_result, hssc_result, program,
            subject_selection, heard_about, student_phone, guardian_phone, email, city,
            preferred_contact, residential_address, area_town, address_city, guardian_name,
            guardian_relationship, guardian_occupation, guardian_contact, learning_goals,
            declaration_accepted, student_photo_path, enrollment_details_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          requestRef,
          fullName.slice(0, 120),
          fatherGuardianName.slice(0, 120),
          enrollmentDetails.date_of_birth,
          enrollmentDetails.gender,
          grade,
          schoolCollege || 'Not Provided',
          enrollmentDetails.board,
          enrollmentDetails.ssc_result,
          enrollmentDetails.hssc_result,
          program.slice(0, 100),
          subjects.join(', ').slice(0, 500),
          enrollmentDetails.heard_about,
          whatsapp.slice(0, 30),
          enrollmentDetails.guardian_phone,
          email,
          enrollmentDetails.city,
          enrollmentDetails.preferred_contact,
          enrollmentDetails.residential_address || 'Not Provided',
          enrollmentDetails.area_town,
          enrollmentDetails.address_city,
          enrollmentDetails.guardian_name || fatherGuardianName.slice(0,120),
          enrollmentDetails.guardian_relationship,
          enrollmentDetails.guardian_occupation,
          enrollmentDetails.guardian_contact,
          enrollmentDetails.learning_goals,
          enrollmentDetails.declaration_accepted,
          storedPhotoPath.slice(0, 500),
          JSON.stringify(enrollmentDetails),
        ]
      );
    } else {
      result = await queryDb(
        `INSERT INTO enrollments
           (request_ref, full_name, father_guardian_name, email, whatsapp, school_college, grade, program, subjects_json, enrollment_details_json, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
        [
          requestRef,
          fullName,
          fatherGuardianName,
          email,
          whatsapp,
          schoolCollege,
          grade,
          program,
          JSON.stringify(subjects),
          JSON.stringify(enrollmentDetails),
        ]
      );
    }

    const baseOrigin = normalizeOrigin(appUrl) || `${req.protocol}://${req.get('host')}`;
    const mailRes = await sendEnrollmentReceivedEmail({
      to: email,
      fullName,
      requestRef,
      grade,
      program,
      siteUrl: baseOrigin,
    });
    return res.status(201).json({
      ok: true,
      id: Number(result?.insertId || 0),
      requestRef,
      status: 'pending',
      studentPhotoUrl: storedPhotoUrl || '',
      emailed: Boolean(mailRes.sent),
      emailReason: mailRes.sent ? null : mailRes.reason || null,
    });
  } catch (err) {
    resetSchemaCache();
    const code = getSafeDbErrorCode(err);
    logger.error('enrollment submit error:', code);
    if (err?.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({
        error: 'The enrollments table has not been imported into the database yet.',
      });
    }
    if (err?.code === 'ER_BAD_FIELD_ERROR' || err?.code === 'ER_NO_DEFAULT_FOR_FIELD') {
      return res.status(500).json({
        error: `Enrollments table column mismatch (${err.code}). Please check db/schema/002_academics_enrollments_classes.sql.`,
      });
    }
    if (err?.code === 'ER_DATA_TOO_LONG') {
      return res.status(400).json({
        error: 'One of the form fields is too long. Please shorten it and submit again.',
      });
    }
    if (safeDbErrorCodes.has(code)) {
      return res.status(503).json({
        error: `Database error (${code}). Please try submitting again shortly.`,
      });
    }
    return res.status(500).json({
      error: 'Could not save your enrollment request right now. Please try again.',
    });
  }
 };
}
