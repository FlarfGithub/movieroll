import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { moderateUser } from "@/lib/moderation"

const input = z.discriminatedUnion("ban", [
  z.object({ ban: z.literal(true), reason: z.string().trim().min(1).max(280) }),
  z.object({ ban: z.literal(false) }),
])

export async function POST(request: Request, { params }: RouteContext<"/api/admin/users/[id]/ban">) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "moderation")) return apiError("Too many moderation actions. Try again in a minute.", 429)
  const parsed = input.safeParse(await readJson(request))
  if (!parsed.success) return apiError("Enter a moderation reason of up to 280 characters.", 400)

  const action = parsed.data.ban ? "ban" : "unban"
  const reason = parsed.data.ban ? parsed.data.reason : "Account access restored."
  const outcome = await moderateUser(user.id, (await params).id, action, reason)
  if (outcome === "protected") return apiError("Administrator accounts are protected.", 403)
  if (outcome === "missing") return apiError("User not found.", 404)
  return new NextResponse(null, { status: 204 })
}
