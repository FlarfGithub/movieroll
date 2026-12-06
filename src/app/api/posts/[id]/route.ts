import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson, pageNumber } from "@/lib/http"
import { hasOffensiveText } from "@/lib/content-filter"
import { visibleMember } from "@/lib/member-visibility"

export async function GET(request: Request, { params }: RouteContext<"/api/posts/[id]">) {
  const id = (await params).id
  const page = pageNumber(new URL(request.url).searchParams.get("page"))
  const viewer = await currentUser()
  const active = visibleMember(viewer?.id)
  if (!await prisma.post.findFirst({ where: { id, parentId: null, user: active }, select: { id: true } })) return apiError("Post not found.", 404)
  const rows = await prisma.post.findMany({ where: { parentId: id, user: active },
    select: { id: true, body: true, spoiler: true, createdAt: true, editedAt: true, userId: true, user: { select: { username: true, name: true, avatar: true } }, _count: { select: { likes: { where: { user: active } } } }, likes: { where: { userId: viewer?.id ?? "" }, select: { id: true }, take: 1 } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip: (page - 1) * 20, take: 21 })
  return NextResponse.json({ items: rows.slice(0,20).map(({userId, _count, likes, ...row}) => ({...row, own: userId === viewer?.id, likeCount: _count.likes, isLiked: likes.length > 0})), hasNext: rows.length > 20 })
}

export async function PATCH(request: Request, { params }: RouteContext<"/api/posts/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to edit posts.", 401)
  if (!allowMutation(user.id, "post", 12)) return apiError("Please wait before editing again.", 429)
  const input = z.object({ body: z.string().trim().min(1).max(2000), spoiler: z.boolean() }).strict().safeParse(await readJson(request, 16384))
  if (!input.success) return apiError("Enter valid post text.", 400)
  if (hasOffensiveText(input.data.body)) return apiError("Please remove offensive language from your post.", 400)
  const result = await prisma.post.updateMany({ where: { id: (await params).id, userId: user.id }, data: {...input.data, editedAt: new Date()} })
  return result.count ? new NextResponse(null, { status: 204 }) : apiError("Post not found.", 404)
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/posts/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to delete posts.", 401)
  if (!allowMutation(user.id, "post", 12)) return apiError("Please wait before deleting again.", 429)
  await prisma.post.deleteMany({ where: { id: (await params).id, userId: user.id } })
  return new NextResponse(null, { status: 204 })
}
