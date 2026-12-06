import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { decideContentAppeal } from "@/lib/content-cases"

const schema = z.object({ accept: z.boolean(), decision: z.string().trim().min(5).max(500) }).strict()

export async function POST(request: Request, { params }: RouteContext<"/api/admin/content-appeals/[id]">) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "moderation")) return apiError("Too many moderation actions. Try again in a minute.", 429)
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Choose a decision and enter a reason of 5–500 characters.", 400)
  const result = await decideContentAppeal(user.id, (await params).id, input.data.accept, input.data.decision)
  if (result === "forbidden") return apiError("Administrator access is required.", 403)
  if (result === "missing") return apiError("Appeal not found.", 404)
  if (result === "changed") return apiError("This appeal is no longer open. Refresh the queue.", 409)
  return new NextResponse(null, { status: 204 })
}
