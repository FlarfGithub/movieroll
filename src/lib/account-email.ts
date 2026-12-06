import { createHash, randomBytes } from "node:crypto"
import { prisma } from "./db"
import { hashPassword, takeAttempt } from "./credentials"

type Purpose = "verify" | "reset"
const digest = (token: string) => createHash("sha256").update(token).digest("hex")

export function verificationRequired() {
  return process.env.EMAIL_VERIFICATION_REQUIRED === "1" || !!process.env.RESEND_API_KEY?.trim()
}

function deliveryConfig() {
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.MAIL_FROM?.trim()
  try {
    const url = new URL(process.env.NEXTAUTH_URL ?? "")
    if (url.username || url.password || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname)))) return null
    return key && from ? { key, from, origin: url.origin } : null
  } catch { return null }
}

export const emailDeliveryAvailable = () => !!deliveryConfig()

export async function sendAccountEmail(email: string, purpose: Purpose) {
  const config = deliveryConfig()
  if (!config) return false
  if (!takeAttempt("email:all", 30, 60_000) || !takeAttempt("email:" + purpose + ":" + email, 3, 60 * 60_000)) return false
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, emailVerified: true, sessionVersion: true, isActive: true, isBanned: true } })
  if (!user?.isActive || user.isBanned || (purpose === "verify" && user.emailVerified) || (purpose === "reset" && !user.emailVerified)) return true

  // Store only a digest; the raw link is sent exclusively to the account mailbox.
  const token = randomBytes(32).toString("base64url")
  const hash = digest(token)
  const expiresAt = new Date(Date.now() + (purpose === "verify" ? 24 * 60 : 30) * 60_000)
  const fields = { digest: hash, email: user.email, sessionVersion: user.sessionVersion, expiresAt }
  await prisma.$transaction(async tx => {
    await tx.emailAction.deleteMany({ where: { expiresAt: { lte: new Date() } } })
    await tx.emailAction.upsert({ where: { userId_purpose: { userId: user.id, purpose } }, create: { userId: user.id, purpose, ...fields }, update: fields })
  })
  // Fragments stay out of request URLs, access logs, and Referer headers.
  const link = `${config.origin}/auth/${purpose === "verify" ? "verify-email" : "reset-password"}#${token}`
  const subject = purpose === "verify" ? "Verify your MovieRoll email" : "Reset your MovieRoll password"
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.from, to: [user.email], subject, text: `${subject}\n\n${link}\n\nThis link expires in ${purpose === "verify" ? "24 hours" : "30 minutes"}. If you did not request it, you can ignore this email.` }),
    })
    if (!response.ok) throw new Error("Email delivery rejected")
    await response.body?.cancel()
    return true
  } catch {
    // Keep provider errors and private addresses out of browser responses and logs.
    await prisma.emailAction.deleteMany({ where: { digest: hash } })
    console.error("Account email delivery failed")
    return false
  }
}

export async function consumeAccountEmail(purpose: Purpose, token: string, newPassword?: string) {
  const hash = digest(token)
  const action = await prisma.emailAction.findUnique({ where: { digest: hash }, include: { user: { select: { email: true, emailVerified: true, isActive: true, isBanned: true, sessionVersion: true } } } })
  if (!action || action.purpose !== purpose || action.expiresAt <= new Date() || !action.user.isActive || action.user.isBanned || action.email !== action.user.email || action.sessionVersion !== action.user.sessionVersion || (purpose === "reset" && !action.user.emailVerified)) return false
  if (!newPassword || (purpose === "verify" && action.user.emailVerified)) return false
  // The mailbox owner sets the password at verification, so a pre-registered password cannot survive activation.
  const password = await hashPassword(newPassword)
  return prisma.$transaction(async tx => {
    // Consume and modify the account in one transaction. Replays and concurrent resets lose.
    const consumed = await tx.emailAction.deleteMany({ where: { digest: hash, purpose, expiresAt: { gt: new Date() } } })
    if (!consumed.count) return false
    const changed = await tx.user.updateMany({ where: { id: action.userId, email: action.email, sessionVersion: action.sessionVersion, isActive: true, isBanned: false, emailVerified: purpose === "verify" ? null : { not: null } }, data: { password, sessionVersion: { increment: 1 }, ...(purpose === "verify" ? { emailVerified: new Date() } : {}) } })
    if (changed.count) await tx.emailAction.deleteMany({ where: { userId: action.userId } })
    return changed.count === 1
  })
}
