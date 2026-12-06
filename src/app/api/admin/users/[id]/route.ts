import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { clearProfileField, moderateUser } from "@/lib/moderation"

export async function PATCH(request: Request, { params }: RouteContext<"/api/admin/users/[id]">) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "moderation")) return apiError("Too many moderation actions. Try again in a minute.", 429)
  const input = z.object({ field: z.enum(["name", "bio", "avatar"]), reason: z.string().trim().min(5).max(500) }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Choose a profile field and enter a reason of 5–500 characters.", 400)
  const outcome = await clearProfileField(user.id, (await params).id, input.data.field, input.data.reason)
  if (outcome === "protected") return apiError("Administrator access is required.", 403)
  if (outcome === "missing") return apiError("User not found.", 404)
  return new NextResponse(null, { status: 204 })
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/admin/users/[id]">) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "moderation")) return apiError("Too many moderation actions. Try again in a minute.", 429)
  const outcome = await moderateUser(user.id, (await params).id, "delete", "Account deleted by an administrator.")
  if (outcome === "protected") return apiError("Administrator accounts are protected.", 403)
  if (outcome === "missing") return apiError("User not found.", 404)
  return new NextResponse(null, { status: 204 })
}
