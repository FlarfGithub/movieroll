import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson } from "@/lib/http"

export async function GET() {
  const user = await currentUser()
  if (!user) return apiError("Sign in to manage privacy.", 401)
  const profile = await prisma.user.findUnique({ where: { id: user.id }, select: { watchlistPrivate: true } })
  return NextResponse.json(profile)
}

export async function PATCH(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to manage privacy.", 401)
  if (!allowMutation(user.id, "privacy", 15)) return apiError("Please wait before updating privacy again.", 429)
  const input = z.object({ watchlistPrivate: z.boolean() }).strict().safeParse(await readJson(request))
  if (!input.success) return apiError("Choose a valid privacy setting.", 400)
  const result = await prisma.user.updateMany({ where: { id: user.id, isActive: true, isBanned: false }, data: input.data })
  return result.count ? new NextResponse(null, { status: 204 }) : apiError("Account unavailable.", 401)
}
