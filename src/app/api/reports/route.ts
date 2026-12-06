import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { apiError, readJson } from "@/lib/http"
import { takeAttempt } from "@/lib/credentials"
import { submitReport } from "@/lib/social"
export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to report activity.", 401)
  const input = z.object({ kind: z.enum(["roll", "watchlist", "post", "profile-name", "profile-bio", "profile-avatar", "profile-username"]), id: z.string().min(1).max(64), reason: z.string().trim().min(5).max(280) }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Enter a reason of 5–280 characters.", 400)
  if (!takeAttempt("report:" + user.id, 15, 60_000)) return apiError("Please wait before submitting another report.", 429)
  const result = await submitReport(user.id, input.data.kind, input.data.id, input.data.reason)
  if (result === "missing") return apiError("Activity no longer exists.", 404)
  if (result === "self") return apiError("You can remove your own activity instead.", 400)
  return new NextResponse(null, { status: 204 })
}
