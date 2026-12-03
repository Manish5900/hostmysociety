import nodemailer from "nodemailer"
import { env } from "@/lib/env"

/** Sends an email (plain text, plus HTML when given). In dev, without SMTP or on failure, logs `devLog` instead. */
async function sendMail(to: string, subject: string, text: string, devLog: string, html?: string) {
  if (!env.smtpEmail || !env.smtpPassword) {
    if (env.isProduction) throw new Error("SMTP is not configured")
    console.warn(`[mail] SMTP not configured. ${devLog}`)
    return
  }

  const transport = nodemailer.createTransport({
    host: env.smtpHost,
    port: 465,
    secure: true,
    auth: { user: env.smtpEmail, pass: env.smtpPassword },
  })

  try {
    await transport.sendMail({ from: `SocietyHub <${env.smtpEmail}>`, to, subject, text, html })
  } catch (error) {
    if (env.isProduction) throw error
    console.warn(`[mail] Sending failed (${(error as Error).message.split("\n")[0]}). ${devLog}`)
  }
}

export function sendOtpEmail(to: string, otp: string) {
  return sendMail(
    to,
    "Your SocietyHub password reset code",
    `Your verification code is ${otp}. It expires in 10 minutes. If you didn't request this, ignore this email.`,
    `OTP for ${to}: ${otp}`
  )
}

const signInUrl = () => `${process.env.NEXT_PUBLIC_SITE_URL ?? ""}/signin`

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!)

type CredentialsEmail = {
  greeting: string
  /** Paragraphs shown above the sign-in details. */
  intro: string[]
  email: string
  tempPassword: string
}

/**
 * Sign-in details email: intro, username + password, a "Sign in" button, then the sign-off.
 * Inline styles and table layout so it renders the same in Gmail, Outlook and mobile clients.
 */
function credentialsHtml({ greeting, intro, email, tempPassword }: CredentialsEmail) {
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;"
  const p = `margin:0 0 16px;${font}font-size:15px;line-height:1.6;color:#1f2937;`
  const label = `padding:4px 16px 4px 0;${font}font-size:14px;color:#6b7280;white-space:nowrap;`
  const value = `padding:4px 0;${font}font-size:14px;color:#111827;font-weight:600;`

  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f3f4f6;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;padding:32px;">
            <tr>
              <td>
                <p style="${p}">${escapeHtml(greeting)}</p>
                ${intro.map((line) => `<p style="${p}">${escapeHtml(line)}</p>`).join("\n                ")}
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px 16px;">
                  <tr><td style="${label}">Username</td><td style="${value}">${escapeHtml(email)}</td></tr>
                  <tr><td style="${label}">Password</td><td style="${value}font-family:Menlo,Consolas,monospace;">${escapeHtml(tempPassword)}</td></tr>
                </table>
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">
                  <tr>
                    <td style="border-radius:6px;background:#4f46e5;">
                      <a href="${escapeHtml(signInUrl())}" target="_blank" style="display:inline-block;padding:10px 24px;${font}font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">Sign in</a>
                    </td>
                  </tr>
                </table>
                <p style="${p}margin:0;">Regards,<br />SocietyHub</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

function credentialsText({ greeting, intro, email, tempPassword }: CredentialsEmail) {
  return [
    greeting,
    ...intro,
    `Username: ${email}\nPassword: ${tempPassword}`,
    `Sign in: ${signInUrl()}`,
    "Regards,\nSocietyHub",
  ].join("\n\n")
}

export function sendSocietyAdminInviteEmail(to: string, firstName: string, societyName: string, tempPassword: string) {
  const content: CredentialsEmail = {
    greeting: `Hi ${firstName},`,
    intro: [
      `You have been added as the admin of ${societyName} on SocietyHub.`,
      "Use the details below to sign in, then change your password from Settings.",
    ],
    email: to,
    tempPassword,
  }
  return sendMail(
    to,
    `You're the admin of ${societyName} on SocietyHub`,
    credentialsText(content),
    `Password for ${to}: ${tempPassword}`,
    credentialsHtml(content)
  )
}

/** Sent to the society's contact email when the society was onboarded without a named admin. */
export function sendSocietyCredentialsEmail(to: string, societyName: string, tempPassword: string) {
  const content: CredentialsEmail = {
    greeting: "Hello,",
    intro: [
      `${societyName} has been onboarded on SocietyHub. Use the admin account below to manage the society.`,
      "Sign in with these details, then change your password from Settings.",
    ],
    email: to,
    tempPassword,
  }
  return sendMail(
    to,
    `${societyName} is now on SocietyHub`,
    credentialsText(content),
    `Society admin credentials for ${to}: ${tempPassword}`,
    credentialsHtml(content)
  )
}

/** Sent to someone invited from the Members page (committee member, owner, tenant, ...). */
export function sendMemberInviteEmail(
  to: string,
  firstName: string,
  societyName: string,
  roleLabel: string,
  tempPassword: string,
  /** Their houses, e.g. ["A-101", "B-204"]; all listed in this one email. */
  houses: string[] = []
) {
  const houseList = houses.length ? ` of ${houses.join(", ")}` : ""
  const content: CredentialsEmail = {
    greeting: `Hi ${firstName},`,
    intro: [
      `You have been invited to ${societyName} on SocietyHub as ${roleLabel}${houseList}.`,
      "Use the details below to sign in, then change your password from Settings.",
    ],
    email: to,
    tempPassword,
  }
  return sendMail(
    to,
    `You're invited to ${societyName} on SocietyHub`,
    credentialsText(content),
    `Member password for ${to}: ${tempPassword}`,
    credentialsHtml(content)
  )
}
