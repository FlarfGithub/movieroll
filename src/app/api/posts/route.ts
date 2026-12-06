import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { hasOffensiveText } from "@/lib/content-filter"
import { visibleMember } from "@/lib/member-visibility"

const schema = z.object({
  body: z.string().trim().min(1).max(2000),
  watchlistId: z.string().min(1).max(64).optional(),
  parentId: z.string().min(1).max(64).optional(),
  rating: z.number().int().min(1).max(10).optional(),
  spoiler: z.boolean().default(false),
}).strict().refine(v => !v.rating || !!v.watchlistId).refine(v => !(v.parentId && v.watchlistId))

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to post.", 401)
  if (!allowMutation(user.id, "post", 12)) return apiError("Please wait before posting again.", 429)
  const input = schema.safeParse(await readJson(request, 16384))
  if (!input.success) return apiError("Write between 1 and 2000 characters and choose a valid rating.", 400)
  const { body, watchlistId, parentId, rating, spoiler } = input.data
  if (hasOffensiveText(body)) return apiError("Please remove offensive language from your post.", 400)
  const post = await prisma.$transaction(async db => {
    // Only the owner of a watched entry can attach a review to it.
    const watched = watchlistId ? await db.watchlistItem.findFirst({
      where: { id: watchlistId, userId: user.id, watchedAt: { not: null } },
      select: { movie: { select: { tmdbId: true, title: true } }, tvSeries: { select: { tmdbId: true, name: true } } },
    }) : null
    if (watchlistId && !watched) return null
    if (parentId && !await db.post.findFirst({ where: { id: parentId, parentId: null, user: visibleMember(user.id) }, select: { id: true } })) return null
    return db.post.create({ data: {
      userId: user.id, body, parentId, spoiler, rating,
      titleId: watched?.movie?.tmdbId ?? watched?.tvSeries?.tmdbId,
      titleType: watched ? watched.movie ? "movie" : "tv" : undefined,
      title: watched?.movie?.title ?? watched?.tvSeries?.name,
    }, select: { id: true } })
  })
  return post ? NextResponse.json(post, { status: 201 }) : apiError("Mark your own saved title as watched first, or choose an available post.", 400)
}
