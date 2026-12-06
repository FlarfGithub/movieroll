import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, pageNumber, readJson } from "@/lib/http"

export async function GET(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to manage your restrictions.", 401)
  const page = pageNumber(new URL(request.url).searchParams.get("page"))
  const rows = await prisma.memberRestriction.findMany({
    where: { ownerId: user.id },
    select: { kind: true, target: { select: { username: true } } },
    orderBy: [{ createdAt: "desc" }, { targetId: "desc" }, { kind: "asc" }],
    skip: (page - 1) * 20, take: 21,
  })
  return NextResponse.json({ items: rows.slice(0, 20), hasNext: rows.length > 20 })
}

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to manage your restrictions.", 401)
  if (!allowMutation(user.id, "restriction", 30)) return apiError("Please wait before making more changes.", 429)
  const input = z.object({ username: z.string().min(1).max(20), kind: z.enum(["BLOCK", "MUTE"]), enabled: z.boolean() }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Choose a valid member and restriction.", 400)
  const { username, kind, enabled } = input.data
  const changed = await prisma.$transaction(async db => {
    if (!await db.user.findFirst({ where: { id: user.id, isActive: true, isBanned: false }, select: { id: true } })) return false
    const target = await db.user.findUnique({ where: { username }, select: { id: true } })
    if (!target || target.id === user.id) return false
    const key = { ownerId: user.id, targetId: target.id, kind }
    if (!enabled) await db.memberRestriction.deleteMany({ where: key })
    else {
      await db.memberRestriction.upsert({ where: { ownerId_targetId_kind: key }, create: key, update: {} })
      // Blocking ends follows in both directions. Unblocking does not restore them.
      if (kind === "BLOCK") await db.follow.deleteMany({ where: { OR: [
        { followerId: user.id, followingId: target.id },
        { followerId: target.id, followingId: user.id },
      ] } })
    }
    return true
  })
  return changed ? new NextResponse(null, { status: 204 }) : apiError("Member unavailable.", 404)
}
