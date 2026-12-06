import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { resolveReport } from "@/lib/social"
export async function POST(request: Request, { params }: RouteContext<"/api/admin/reports/[id]">) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "moderation")) return apiError("Too many moderation actions. Try again in a minute.", 429)
  const input = z.object({ action: z.enum(["dismiss", "remove"]), note: z.string().trim().max(500).optional(), version: z.string().regex(/^[a-f0-9]{64}$/).optional() }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Invalid report action.", 400)
  const outcome = await resolveReport(user.id, (await params).id, input.data.action, input.data.note, input.data.version)
  if (outcome === "changed") return apiError("Content changed since it was reviewed. Refresh the report and review the current content.", 409)
  if (outcome === "unsupported") return apiError("Use account moderation for username reports.", 400)
  if (!outcome) return apiError("Report already resolved or missing.", 404)
  return new NextResponse(null, { status: 204 })
}
