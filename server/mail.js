// Pošiljanje e-pošte prek SMTP (Purelymail podpira standardni SMTP).
import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (transporter) return transporter;
  const host = process.env.SMTP_HOST || 'smtp.purelymail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';

  if (!user || !pass) {
    throw new Error('Manjkajo podatki za pošiljanje e-pošte. Nastavi SMTP_USER in SMTP_PASS.');
  }

  // Port 465 → SSL/TLS, 587 → STARTTLS.
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;

  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
  return transporter;
}

export async function sendVerificationEmail(to, code) {
  const from = process.env.SMTP_USER || '';
  const text = [
    'Pozdravljen,',
    '',
    `Tvoja koda za potrditev računa Znam je: ${code}`,
    '',
    'Koda velja 10 minut. Če nisi ti ustvaril računa, to sporočilo prezri.',
    '',
    'Lep pozdrav,',
    'ekipa Znam',
  ].join('\n');

  const html = `<!doctype html>
<html lang="sl">
  <body style="margin:0;padding:0;background-color:#fafaf7;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#fafaf7;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background-color:#ffffff;border:1px solid #e6e6e0;border-radius:16px;">
            <tr>
              <td style="padding:32px 28px;">
                <p style="margin:0 0 8px;font-size:22px;font-weight:700;color:#1a1a1a;">Pozdravljen,</p>
                <p style="margin:0 0 24px;font-size:16px;line-height:24px;color:#6b6b66;">
                  Prejeli smo tvojo registracijo v Znam. Za potrditev vnesi spodnjo kodo.
                </p>
                <p style="margin:0 0 24px;font-size:32px;font-weight:700;letter-spacing:8px;color:#1a1a1a;text-align:center;">${code}</p>
                <p style="margin:0 0 24px;font-size:14px;line-height:20px;color:#6b6b66;">
                  Koda velja 10 minut. Če nisi ti ustvaril računa, to sporočilo prezri.
                </p>
                <p style="margin:0;font-size:14px;line-height:20px;color:#6b6b66;">
                  Lep pozdrav,<br />ekipa Znam
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const info = await getTransporter().sendMail({
    from: `Znam <${from}>`,
    to,
    subject: 'Tvoja koda za potrditev računa',
    text,
    html,
  });
  return info;
}
