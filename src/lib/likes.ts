import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "./auth"
import { prisma } from "./db"
import { allowMutation, apiError, readJson } from "./http"
import { activeMember, visibleMember, watchlistMember } from "./member-visibility"

const schema = z.object({ liked: z.boolean() }).strict()

export async function updateLike(request: Request, kind: "roll" | "watchlist" | "post", id: string) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to like activity.", 401)
  if (!allowMutation(user.id, "like")) return apiError("Too many updates. Try again in a minute.", 429)
  const result = schema.safeParse(await readJson(request))
  if (!result.success) return apiError("Choose whether to like this activity.", 400)
  const { liked } = result.data

  const owner = { user: visibleMember(user.id) }
  const state = await prisma.$transaction(async (db) => {
    if (!await db.user.findFirst({ where: { id: user.id, ...activeMember }, select: { id: true } })) return null
    const target = kind === "roll"
      ? await db.roll.findFirst({ where: { id, ...owner }, select: { id: true } })
      : kind === "post" ? await db.post.findFirst({ where: { id, ...owner, OR: [{ parentId: null }, { parent: owner }] }, select: { id: true } }) : await db.watchlistItem.findFirst({ where: { id, user: watchlistMember(user.id) }, select: { id: true } })
    if (!target) return null

    const foreign = kind === "roll" ? { rollId: id } : kind === "post" ? { postId: id } : { watchlistItemId: id }
    const data = { userId: user.id, ...foreign }
    if (liked) {
      const where = kind === "roll"
        ? { userId_rollId: { userId: user.id, rollId: id } }
        : kind === "post" ? { userId_postId: { userId: user.id, postId: id } } : { userId_watchlistItemId: { userId: user.id, watchlistItemId: id } }
      await db.like.upsert({ where, create: data, update: {} })
    } else {
      await db.like.deleteMany({ where: data })
    }

    return { liked, likeCount: await db.like.count({ where: { ...foreign, user: visibleMember(user.id) } }) }
  })

  return state ? NextResponse.json(state) : apiError("Activity not found.", 404)
}
