import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { BusyError, checkPassword, hashPassword, takeAttempt } from "@/lib/credentials"
import { prisma } from "@/lib/db"
import { apiError, readJson } from "@/lib/http"

const schema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(15).max(128) }).strict()

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to change your password.", 401)
  if (!takeAttempt("password-change:" + user.id, 5, 15 * 60_000)) return apiError("Too many password attempts. Try again later.", 429)
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Enter your current password and a new password of at least 15 characters.", 400)
  const { currentPassword, newPassword } = input.data
  if (currentPassword === newPassword) return apiError("Choose a different password.", 400)
  const account = await prisma.user.findFirst({ where: { id: user.id, isActive: true, isBanned: false }, select: { password: true, sessionVersion: true } })
  try {
    if (!account || !await checkPassword(currentPassword, account.password)) return apiError("Current password is incorrect.", 403)
    const password = await hashPassword(newPassword)
    // Reject a concurrent password change or ban; invalidate every existing session.
    const changed = await prisma.user.updateMany({ where: { id: user.id, isActive: true, isBanned: false, password: account.password, sessionVersion: account.sessionVersion }, data: { password, sessionVersion: { increment: 1 } } })
    if (!changed.count) return apiError("Your account changed. Sign in again.", 409)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    if (error instanceof BusyError) return apiError(error.message, 429)
    throw error
  }
}
