import { NextResponse } from "next/server"
import { apiError } from "@/lib/http"
import { publicProfile } from "@/lib/library"
import { currentUser } from "@/lib/auth"

export async function GET(_request: Request, { params }: RouteContext<"/api/users/[username]">) {
  const viewer = await currentUser()
  const user = await publicProfile((await params).username, viewer?.id)
  if (!user) return apiError("Profile not found.", 404)
  return NextResponse.json({ ...user, _count: { ...user._count, watchlist: user.watchlistPrivate && viewer?.id !== user.id ? null : user._count.watchlist } })
}
