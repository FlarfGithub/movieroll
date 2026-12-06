import { Prisma } from "@/generated/prisma/client"
import { NextResponse } from "next/server"
import { registerSchema } from "@/lib/auth"
import { BusyError, hashPassword, takeAttempt } from "@/lib/credentials"
import { prisma } from "@/lib/db"
import { apiError, readJson } from "@/lib/http"
import { hasOffensiveText } from "@/lib/content-filter"
import { emailDeliveryAvailable, sendAccountEmail, verificationRequired } from "@/lib/account-email"

export async function POST(request: Request) {
  const result = registerSchema.safeParse(await readJson(request))
  if (!result.success) return apiError(result.error.issues[0].message, 400)
  const { email, username, name, password } = result.data
  if (hasOffensiveText(username, name)) return apiError("Please choose a username and name without offensive language.", 400)
  if (verificationRequired() && !emailDeliveryAvailable()) return apiError("Account email delivery is not configured. Please contact the administrator.", 503)

  if (!takeAttempt("register:all", 20, 60_000) || !takeAttempt("register:" + email.toLowerCase(), 4, 60 * 60_000)) {
    return apiError("Too many registration attempts. Please try again later.", 429)
  }

  try {
    const hashedPassword = await hashPassword(password)
    await prisma.$transaction(async tx => {
      const account = await tx.user.create({
        data: { email: email.toLowerCase(), username: username.toLowerCase(), name: name || null, password: hashedPassword },
        select: { id: true },
      })
      // Check after inserting, inside the same write transaction. Concurrent
      // registrations cannot both become the first administrator.
      if (await tx.user.count() === 1) {
        await tx.user.update({ where: { id: account.id }, data: { isAdmin: true } })
      }
    })
    const required = verificationRequired()
    const sent = required ? await sendAccountEmail(email.toLowerCase(), "verify").catch(() => false) : false
    return NextResponse.json({ created: true, verificationRequired: required, verificationSent: sent }, { status: 201 })
  } catch (error) {
    if (error instanceof BusyError) return apiError(error.message, 429)
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return apiError("An account already uses those details.", 409)
    }
    return apiError("MovieRoll could not create your account.", 500)
  }
}
