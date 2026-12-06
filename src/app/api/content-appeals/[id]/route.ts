import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { submitContentAppeal } from "@/lib/content-cases"

const schema = z.object({ statement: z.string().trim().min(10).max(2000) }).strict()

export async function POST(request: Request, { params }: RouteContext<"/api/content-appeals/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to request a review.", 401)
  if (!allowMutation(user.id, "content-appeal", 10)) return apiError("Please wait before submitting another appeal.", 429)
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Enter an appeal statement of 10–2000 characters.", 400)
  const result = await submitContentAppeal(user.id, (await params).id, input.data.statement)
  if (result === "forbidden") return apiError("Account access is required.", 403)
  if (result === "missing") return apiError("Moderation case not found.", 404)
  if (result === "changed") return apiError("This case can no longer be appealed.", 409)
  return new NextResponse(null, { status: 204 })
}
