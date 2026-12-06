import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { z } from "zod"
import { allowMutation, apiError, readJson } from "@/lib/http"

export async function DELETE(_request: Request, { params }: RouteContext<"/api/watchlist/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to update your watchlist.", 401)
  if (!allowMutation(user.id, "watchlist")) return apiError("Too many watchlist updates. Try again in a minute.", 429)
  await prisma.watchlistItem.deleteMany({ where: { id: (await params).id, userId: user.id } })
  return new NextResponse(null, { status: 204 })
}

export async function PATCH(request: Request, { params }: RouteContext<"/api/watchlist/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to update your watchlist.", 401)
  if (!allowMutation(user.id, "watchlist")) return apiError("Too many updates.", 429)
  const input = z.object({ watched: z.boolean() }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Choose a watched status.", 400)
  const result = await prisma.watchlistItem.updateMany({ where: { id: (await params).id, userId: user.id }, data: { watchedAt: input.data.watched ? new Date() : null } })
  return result.count ? new NextResponse(null, { status: 204 }) : apiError("Saved title not found.", 404)
}
