import { NextResponse } from "next/server"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson } from "@/lib/http"
import { hasOffensiveText } from "@/lib/content-filter"
const schema = z.object({ name: z.string().trim().max(60), bio: z.string().trim().max(280) }).strict()
export async function PATCH(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to edit your profile.", 401)
  if (!allowMutation(user.id, "profile", 15)) return apiError("Too many profile updates. Try again in a minute.", 429)
  const input = schema.safeParse(await readJson(request))
  if (!input.success) return apiError("Use up to 60 characters for your name and 280 for your bio.", 400)
  if (hasOffensiveText(input.data.name, input.data.bio)) return apiError("Please remove offensive language from your profile.", 400)
  await prisma.user.updateMany({ where: { id: user.id, isActive: true, isBanned: false }, data: { name: input.data.name || null, bio: input.data.bio || null } })
  return new NextResponse(null, { status: 204 })
}
