import { NextResponse } from "next/server"
import { z } from "zod"
import { consumeAccountEmail, emailDeliveryAvailable, sendAccountEmail } from "@/lib/account-email"
import { BusyError, takeAttempt } from "@/lib/credentials"
import { apiError, readJson } from "@/lib/http"

const emailInput = z.object({ email: z.string().trim().max(254).email() }).strict()
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
const consumeInput = z.object({ token, password: z.string().min(15).max(128) }).strict()

export async function POST(request: Request, context: RouteContext<"/api/auth/email/[action]">) {
  const { action } = await context.params
  if (action === "request-verification" || action === "request-reset") {
    const input = emailInput.safeParse(await readJson(request))
    if (!input.success) return apiError("Enter a valid email address.", 400)
    if (!emailDeliveryAvailable()) return apiError("Account email delivery is not available. Please contact the administrator.", 503)
    // Unknown, banned, unverified and throttled accounts get the same response.
    await sendAccountEmail(input.data.email.toLowerCase(), action === "request-verification" ? "verify" : "reset").catch(() => false)
    return NextResponse.json({ accepted: true }, { status: 202 })
  }
  if (action !== "verify" && action !== "reset") return apiError("Unknown account action.", 404)
  if (!takeAttempt("email:consume:all", 60, 60_000)) return apiError("Too many attempts. Try again later.", 429)
  const body = await readJson(request)
  const input = consumeInput.safeParse(body)
  if (!input.success) return apiError("Use a valid email link and a password of at least 15 characters.", 400)
  try {
    const success = await consumeAccountEmail(action, input.data.token, input.data.password)
    return success ? new NextResponse(null, { status: 204 }) : apiError("This link is invalid or expired. Request a new one.", 400)
  } catch (error) {
    if (error instanceof BusyError) return apiError(error.message, 429)
    return apiError("The account could not be updated. Please try again.", 500)
  }
}
