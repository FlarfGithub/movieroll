import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError } from "@/lib/http"
import { moderationHistory } from "@/lib/moderation"

export async function GET(request: Request) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "audit-export", 4)) return apiError("Please wait before exporting again.", 429)
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100)
  const entries = await moderationHistory(1, 1001, query)
  return NextResponse.json({ exportedAt: new Date().toISOString(), query, truncated: entries.length > 1000, entries: entries.slice(0, 1000) }, { headers: { "Cache-Control": "no-store", "Content-Disposition": 'attachment; filename="movieroll-audit.json"' } })
}
