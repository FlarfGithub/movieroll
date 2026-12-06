import { NextResponse } from "next/server"
import { z } from "zod"
import { getAvailability, titleKeySchema } from "@/lib/catalog"
import { takeAttempt } from "@/lib/credentials"
import { apiError } from "@/lib/http"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const parsed = titleKeySchema.extend({ region: z.enum(["US", "RO", "GB", "CA", "AU", "DE", "FR", "ES", "IT", "IN", "BR", "JP"]) }).safeParse({
    type: params.get("type"), tmdbId: Number(params.get("tmdbId")), region: params.get("region"),
  })
  if (!parsed.success) return apiError("Choose a title and a valid region.", 400)
  if (!takeAttempt("availability:all", 180, 60_000)) return apiError("Try checking availability again in a minute.", 429)
  try {
    const { type, tmdbId, region } = parsed.data
    const availability = await getAvailability(type, tmdbId, region)
    return availability ? NextResponse.json(availability) : apiError("Title not found.", 404)
  } catch {
    return apiError("Streaming information is temporarily unavailable.", 502)
  }
}
