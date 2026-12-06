import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { BusyError, checkPassword, takeAttempt } from "@/lib/credentials"
import { apiError, readJson } from "@/lib/http"
import { memberAppeal } from "@/lib/appeals"

const schema = z.object({ email: z.string().trim().max(254).email(), password: z.string().min(1).max(128), statement: z.string().trim().min(10).max(1500).optional() }).strict()

export async function POST(request: Request) {
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Enter valid account details and, if submitting an appeal, a statement of 10–1500 characters.", 400)
  const { email, password, statement } = input.data
  const normalized = email.toLowerCase()
  // Share the sign-in quota so the appeal form cannot become a separate
  // route for trying account passwords. No session is created here.
  if (!takeAttempt("login:all", 60, 60_000) || !takeAttempt("login:" + normalized, 8, 15 * 60_000)) return apiError("Too many attempts. Try again later.", 429)
  const user = await prisma.user.findUnique({ where: { email: normalized }, select: { id: true, password: true, sessionVersion: true } })
    ?? (normalized !== email ? await prisma.user.findUnique({ where: { email }, select: { id: true, password: true, sessionVersion: true } }) : null)
  try {
    if (!await checkPassword(password, user?.password) || !user) return apiError("Account details could not be verified.", 403)
    const result = await memberAppeal(user, statement)
    if (!result) return apiError("Account details could not be verified.", 403)
    return NextResponse.json(result)
  } catch (error) {
    if (error instanceof BusyError) return apiError(error.message, 429)
    throw error
  }
}
