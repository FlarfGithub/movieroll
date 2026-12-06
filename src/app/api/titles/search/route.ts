import { NextResponse } from "next/server"
import { z } from "zod"
import { searchTitles, titleKeySchema } from "@/lib/catalog"
import { takeAttempt } from "@/lib/credentials"
import { apiError } from "@/lib/http"

const schema = z.object({
  type: titleKeySchema.shape.type,
  q: z.string().trim().min(2).max(120),
  page: z.coerce.number().int().min(1).max(1000),
  year: z.coerce.number().int().min(1920).max(new Date().getFullYear() + 1).optional(),
})

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const input = schema.safeParse({ type: params.get("type"), q: params.get("q"), page: params.get("page") ?? "1", year: params.get("year") ?? undefined })
  if (!input.success) return apiError("Enter a title of 2–120 characters and valid search filters.", 400)
  if (!takeAttempt("title-search:all", 120, 60_000)) return apiError("Too many searches. Try again in a minute.", 429)
  const { type, q, page, year } = input.data
  return NextResponse.json(searchTitles(type, q, page, year))
}
