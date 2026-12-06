import { NextResponse } from "next/server"
import { apiError, pageNumber } from "@/lib/http"
import { publicProfile, savedTitles } from "@/lib/library"
import { currentUser } from "@/lib/auth"

export async function GET(request: Request, { params }: RouteContext<"/api/users/[username]/watchlist">) {
  const viewer = await currentUser()
  const user = await publicProfile((await params).username, viewer?.id)
  if (!user) return apiError("Profile not found.", 404)
  if (user.watchlistPrivate && viewer?.id !== user.id) return apiError("This watchlist is private.", 403)
  return NextResponse.json(await savedTitles(user.id, pageNumber(new URL(request.url).searchParams.get("page"))))
}
