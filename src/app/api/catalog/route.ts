import { NextResponse } from "next/server"
import { catalogOptions, catalogStats, latestTitles, popularTitles, titleKeySchema } from "@/lib/catalog"
import { takeAttempt } from "@/lib/credentials"
import { apiError } from "@/lib/http"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  if (params.get("mode") === "options") {
    if (!takeAttempt("catalog:all", 240, 60_000)) return apiError("Try loading the catalog again in a minute.", 429)
    try {
      return NextResponse.json({ options: catalogOptions(), stats: catalogStats() }, { headers: { "Cache-Control": "no-store" } })
    } catch { return apiError("The discovery catalog is temporarily unavailable.", 503) }
  }
  const input = titleKeySchema.shape.type.safeParse(params.get("type"))
  if (!input.success) return apiError("Choose movies or TV series.", 400)
  if (!takeAttempt("catalog:all", 240, 60_000)) return apiError("Try loading the catalog again in a minute.", 429)
  try {
    return NextResponse.json(params.get("mode") === "latest" ? latestTitles(input.data) : await popularTitles(input.data))
  } catch {
    return apiError("The discovery catalog is temporarily unavailable.", 503)
  }
}
