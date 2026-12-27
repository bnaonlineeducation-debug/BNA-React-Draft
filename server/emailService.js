import nodemailer from 'nodemailer';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMailConfig() {
  const smtpHost = String(process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(String(process.env.SMTP_PORT || '587').trim()) || 587;
  const smtpUser = String(process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const fromEmail =
    String(process.env.SMTP_FROM || '').trim() ||
    (smtpUser ? `Brilliance Nexus Academy <${smtpUser}>` : '');

  if (!smtpUser || !smtpPass) {
    return null;
  }

  // Default to Hostinger SMTP if host not set and non-gmail user; default to Gmail service for Gmail addresses
  const isGmail = !smtpHost && /@gmail\.com$/i.test(smtpUser);
  if (isGmail) {
    return {
      transportOptions: {
        service: 'gmail',
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      },
      fromEmail,
    };
  }

  const host = smtpHost || 'smtp.hostinger.com';
  return {
    transportOptions: {
      host,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    },
    fromEmail,
  };
}

let cachedTransporter = null;
let cachedConfigKey = '';

function getTransporter() {
  const cfg = getMailConfig();
  if (!cfg) return null;
  const key = JSON.stringify({
    host: cfg.transportOptions.host || cfg.transportOptions.service,
    port: cfg.transportOptions.port,
    user: cfg.transportOptions.auth.user,
  });
  if (!cachedTransporter || cachedConfigKey !== key) {
    cachedTransporter = nodemailer.createTransport(cfg.transportOptions);
    cachedConfigKey = key;
  }
  return { transporter: cachedTransporter, fromEmail: cfg.fromEmail };
}

export function isEmailConfigured() {
  return Boolean(getMailConfig());
}

function buildEmailShell({ heading, badge, bodyHtml, ctaLabel, ctaUrl, footerNote }) {
  const safeHeading = escapeHtml(heading);
  const safeBadge = escapeHtml(badge);
  const safeCtaLabel = ctaLabel ? escapeHtml(ctaLabel) : '';
  const safeCtaUrl = ctaUrl ? escapeHtml(ctaUrl) : '';
  const safeFooter = escapeHtml(
    footerNote ||
      'Brilliance Nexus Academy · AKUEB SSC & HSSC Academic Excellence'
  );

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background:#eef3f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;background:#eef3f9;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #d9e2ec;box-shadow:0 12px 30px rgba(10,32,68,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#071b36 0%,#0f3d7a 100%);padding:30px 32px;text-align:left;">
              <div style="display:inline-block;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,0.14);color:#e2edff;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;">
                ${safeBadge}
              </div>
              <h1 style="margin:0;color:#ffffff;font-size:24px;line-height:1.25;font-weight:800;">
                ${safeHeading}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;font-size:15px;line-height:1.65;color:#334155;">
              ${bodyHtml}
              ${
                safeCtaLabel && safeCtaUrl
                  ? `<div style="margin:28px 0 12px;">
                      <a href="${safeCtaUrl}" style="display:inline-block;background:#0f3d7a;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 26px;border-radius:10px;">
                        ${safeCtaLabel}
                      </a>
                    </div>
                    <p style="margin:8px 0 0;font-size:12px;color:#64748b;">
                      Or open this link directly: <a href="${safeCtaUrl}" style="color:#0f3d7a;">${safeCtaUrl}</a>
                    </p>`
                  : ''
              }
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 32px;font-size:12px;color:#64748b;text-align:center;">
              ${safeFooter}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendEnrollmentReceivedEmail({
  to,
  fullName,
  requestRef,
  grade,
  program,
  siteUrl,
}) {
  const mail = getTransporter();
  if (!mail) return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };

  const safeName = escapeHtml(fullName || 'Student');
  const safeRef = escapeHtml(requestRef);
  const safeGrade = escapeHtml(grade || '—');
  const safeProgram = escapeHtml(program || '—');
  const cleanSiteUrl = String(siteUrl || '').replace(/\/+$/, '');

  const html = buildEmailShell({
    badge: 'Enrollment Application Received',
    heading: `Welcome to BNA, ${fullName || 'Student'}!`,
    bodyHtml: `
      <p style="margin:0 0 14px;">Dear <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 18px;">
        Thank you for submitting your enrollment request to <strong>Brilliance Nexus Academy</strong>.
        Our academic team has received your application and will review it shortly.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;margin:0 0 18px;">
        <tr>
          <td style="padding:16px 20px;font-size:14px;line-height:1.8;">
            <div><strong>Application Ref:</strong> <span style="font-family:monospace;color:#0f3d7a;">${safeRef}</span></div>
            <div><strong>Class / Grade:</strong> ${safeGrade}</div>
            <div><strong>Program:</strong> ${safeProgram}</div>
            <div><strong>Status:</strong> Pending Academic Review</div>
          </td>
        </tr>
      </table>
      <p style="margin:0;">
        Once your admission is approved, you will automatically receive an invitation email with your
        official <strong>BNA Student ID</strong>, <strong>login password</strong>, and direct portal access link.
      </p>
    `,
    ctaLabel: cleanSiteUrl ? 'Visit Brilliance Nexus Academy' : '',
    ctaUrl: cleanSiteUrl || '',
    footerNote: 'Brilliance Nexus Academy · Please keep your Application Reference for future inquiries.',
  });

  const text = [
    `Dear ${fullName || 'Student'},`,
    '',
    'Thank you for applying to Brilliance Nexus Academy!',
    `Application Ref: ${requestRef}`,
    `Class / Grade: ${grade || '—'}`,
    `Program: ${program || '—'}`,
    'Status: Pending Academic Review',
    '',
    'Once approved, we will email you your official BNA Student ID, password, and login link.',
  ].join('\n');

  try {
    await mail.transporter.sendMail({
      from: mail.fromEmail,
      to,
      subject: `BNA Enrollment Received — Ref ${requestRef}`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error('enrollment received email error:', err.message);
    return { sent: false, reason: 'SMTP_SEND_FAILED' };
  }
}

export async function sendEnrollmentInvitationEmail({
  to,
  fullName,
  bnaId,
  password,
  grade,
  program,
  classCode,
  loginUrl,
}) {
  const mail = getTransporter();
  if (!mail) return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };

  const safeName = escapeHtml(fullName || 'Student');
  const safeId = escapeHtml(bnaId);
  const safePassword = escapeHtml(password);
  const safeGrade = escapeHtml(grade || '—');
  const safeProgram = escapeHtml(program || '—');
  const safeClass = classCode ? escapeHtml(classCode) : '';

  const html = buildEmailShell({
    badge: 'Admission Approved · Portal Invitation',
    heading: `You’re Invited to Your BNA Student Portal!`,
    bodyHtml: `
      <p style="margin:0 0 14px;">Assalam-o-Alaikum <strong>${safeName}</strong>,</p>
      <p style="margin:0 0 18px;">
        Congratulations! Your enrollment at <strong>Brilliance Nexus Academy</strong> has been approved.
        Your Student Portal account is now active — use the credentials below to sign in and begin your journey.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f6ff;border:1px solid #bfdbfe;border-radius:12px;margin:0 0 20px;">
        <tr>
          <td style="padding:18px 22px;font-size:15px;line-height:1.9;">
            <div><strong>Student ID:</strong> <span style="font-family:monospace;font-size:16px;font-weight:700;color:#0f3d7a;">${safeId}</span></div>
            <div><strong>Password:</strong> <span style="font-family:monospace;font-size:16px;font-weight:700;color:#0f172a;">${safePassword}</span></div>
            <div><strong>Class &amp; Program:</strong> ${safeGrade} · ${safeProgram}</div>
            ${safeClass ? `<div><strong>Assigned Class Code:</strong> <span style="font-family:monospace;">${safeClass}</span></div>` : ''}
          </td>
        </tr>
      </table>
      <p style="margin:0 0 6px;font-size:13px;color:#475569;">
        <strong>How to sign in:</strong> Open the Student Portal below, select <strong>Student</strong>, enter your Student ID and Password, and start exploring your classes, notes, quizzes, and attendance.
      </p>
    `,
    ctaLabel: 'Sign In to Student Portal',
    ctaUrl: loginUrl,
    footerNote: 'Brilliance Nexus Academy · Keep your login credentials private and secure.',
  });

  const text = [
    `Assalam-o-Alaikum ${fullName || 'Student'},`,
    '',
    'Congratulations! Your enrollment at Brilliance Nexus Academy has been approved.',
    '',
    `Student ID: ${bnaId}`,
    `Password: ${password}`,
    `Class & Program: ${grade || '—'} · ${program || '—'}`,
    classCode ? `Assigned Class Code: ${classCode}` : '',
    '',
    `Sign in here: ${loginUrl}`,
    '',
    'Welcome to Brilliance Nexus Academy!',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    await mail.transporter.sendMail({
      from: mail.fromEmail,
      to,
      subject: `Welcome to Brilliance Nexus Academy — Your Student Portal Login (${bnaId})`,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    console.error('invitation email error:', err.message);
    return { sent: false, reason: 'SMTP_SEND_FAILED' };
  }
}
