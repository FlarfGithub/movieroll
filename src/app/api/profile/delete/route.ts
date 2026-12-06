import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { BusyError, checkPassword, takeAttempt } from "@/lib/credentials"
import { apiError, readJson } from "@/lib/http"
import { removeMember } from "@/lib/account-deletion"

const schema = z.object({ password: z.string().min(1).max(128), confirmation: z.literal("DELETE") }).strict()

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to delete your account.", 401)
  if (user.isAdmin) return apiError("Administrator accounts cannot be deleted here.", 403)
  if (!takeAttempt("account-delete:" + user.id, 5, 15 * 60_000)) return apiError("Too many attempts. Try again later.", 429)
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Enter your password and type DELETE to confirm.", 400)
  const account = await prisma.user.findFirst({ where: { id: user.id, isActive: true, isBanned: false, isAdmin: false }, select: { password: true, sessionVersion: true } })
  try {
    if (!account || !await checkPassword(input.data.password, account.password)) return apiError("Current password is incorrect.", 403)
    const result = await prisma.$transaction(async db => {
      // Recheck the account after password verification. A concurrent ban,
      // promotion or password change must invalidate this deletion request.
      const current = await db.user.findFirst({ where: { id: user.id, isActive: true, isBanned: false, isAdmin: false, password: account.password, sessionVersion: account.sessionVersion }, select: { _count: { select: { adminLogs: true } } } })
      if (!current) return "changed"
      if (current._count.adminLogs) return "protected"
      await removeMember(db, user.id)
      return "deleted"
    })
    if (result === "changed") return apiError("Your account changed. Sign in again.", 409)
    if (result === "protected") return apiError("Accounts with administrator history require administrator support.", 403)
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    if (error instanceof BusyError) return apiError(error.message, 429)
    throw error
  }
}
