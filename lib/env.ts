function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing required environment variable: ${name}`)
  return value
}

export const env = {
  get mongodbUrl() {
    return required("MONGODB_URL")
  },
  get mongodbDb() {
    return process.env.MONGODB_DB
  },
  get authSecret() {
    const secret = required("AUTH_SECRET")
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters")
    return secret
  },
  /** Optional. Super admin access is disabled unless this is set (min 32 chars). */
  get superAdminKey() {
    const key = process.env.SUPER_ADMIN_KEY
    return key && key.length >= 32 ? key : undefined
  },
  get smtpHost() {
    return process.env.SMTP_HOST ?? "smtp.gmail.com"
  },
  get smtpEmail() {
    return process.env.SMTP_EMAIL
  },
  get smtpPassword() {
    return process.env.SMTP_PASSWORD
  },
  isProduction: process.env.NODE_ENV === "production",
}
