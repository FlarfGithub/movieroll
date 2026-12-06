import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { findTitle, hasCompleteMetadata, titleKeySchema } from "@/lib/catalog"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, pageNumber, readJson } from "@/lib/http"
import { savedTitles, storeTitle } from "@/lib/library"

export async function GET(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to see your watchlist.", 401)
  const params = new URL(request.url).searchParams
  if (params.has("tmdbId")) {
    const key = titleKeySchema.safeParse({ type: params.get("type"), tmdbId: Number(params.get("tmdbId")) })
    if (!key.success) return apiError("Choose a valid title.", 400)
    const { type, tmdbId } = key.data
    const media = type === "movie" ? { movie: { tmdbId } } : { tvSeries: { tmdbId } }
    const item = await prisma.watchlistItem.findFirst({ where: { userId: user.id, ...media }, select: { id: true } })
    return NextResponse.json(item)
  }
  return NextResponse.json(await savedTitles(user.id, pageNumber(params.get("page"))))
}

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to save titles.", 401)
  if (!allowMutation(user.id, "watchlist")) return apiError("Too many watchlist updates. Try again in a minute.", 429)
  const result = titleKeySchema.safeParse(await readJson(request))
  if (!result.success) return apiError("Choose a valid title.", 400)
  const { type, tmdbId, imdbId } = result.data

  try {
    let relation: { movieId?: string; tvSeriesId?: string } | null
    if (type === "movie") {
      const row = await prisma.movie.findUnique({ where: { tmdbId }, select: { id: true } })
      relation = row ? { movieId: row.id } : null
    } else {
      const row = await prisma.tVSeries.findUnique({ where: { tmdbId }, select: { id: true } })
      relation = row ? { tvSeriesId: row.id } : null
    }

    // Let existing saves remain usable even if their catalog entry changes.
    if (relation) {
      const saved = await prisma.watchlistItem.findFirst({ where: { userId: user.id, ...relation }, select: { id: true } })
      if (saved) return NextResponse.json(saved)
    }
    const title = await findTitle(type, tmdbId, imdbId)
    if (!title) return apiError("Title not found.", 404)
    if (!hasCompleteMetadata(title)) return apiError("This title is waiting for its poster and synopsis to download.", 409)
    relation = await storeTitle(title)

    const unique = relation.movieId
      ? { userId_movieId: { userId: user.id, movieId: relation.movieId } }
      : { userId_tvSeriesId: { userId: user.id, tvSeriesId: relation.tvSeriesId! } }
    const item = await prisma.watchlistItem.upsert({
      where: unique, create: { userId: user.id, ...relation }, update: {}, select: { id: true },
    })
    return NextResponse.json(item)
  } catch {
    return apiError("The title could not be saved right now.", 503)
  }
}
