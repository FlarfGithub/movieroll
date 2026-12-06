import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { apiError, pageNumber } from "@/lib/http"
import { listUsers, moderationHistory } from "@/lib/moderation"

export async function GET(request: Request) {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  const params = new URL(request.url).searchParams
  const [accounts, history] = await Promise.all([
    listUsers(pageNumber(params.get("page")), (params.get("q") ?? "").trim().slice(0, 100)),
    moderationHistory(pageNumber(params.get("historyPage")), 25, (params.get("historyQ") ?? "").trim().slice(0, 100)),
  ])
  return NextResponse.json({ ...accounts, history })
}
