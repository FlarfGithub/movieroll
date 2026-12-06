import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { followStatus } from "@/lib/social"
import { visibleMember, activeMember } from "@/lib/member-visibility"
export async function POST(request: Request, { params }: RouteContext<"/api/users/[username]/follow">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to follow members.", 401)
  if (!allowMutation(user.id, "follow", 30)) return apiError("Too many follow updates. Try again in a minute.", 429)
  const input = z.object({ follow: z.boolean() }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Invalid follow request.", 400)
  const { username } = await params
  const targetId = await prisma.$transaction(async db => {
    if (!await db.user.findFirst({ where: { id: user.id, ...activeMember }, select: { id: true } })) return null
    const target = await db.user.findFirst({ where: { username, ...visibleMember(user.id) }, select: { id: true } })
    if (!target) return null
    if (target.id === user.id) return "self"
    const key = { followerId: user.id, followingId: target.id }
    if (input.data.follow) await db.follow.upsert({ where: { followerId_followingId: key }, create: key, update: {} })
    else await db.follow.deleteMany({ where: key })
    return target.id
  })
  if (targetId === "self") return apiError("You cannot follow yourself.", 400)
  if (!targetId) return apiError("Member not found.", 404)
  return NextResponse.json(await followStatus(user.id, targetId))
}
