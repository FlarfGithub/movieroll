import { NextResponse } from "next/server"
import sharp from "sharp"
import { z } from "zod"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError, readJson } from "@/lib/http"

export async function POST(request: Request) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to edit your picture.", 401)
  if (!allowMutation(user.id, "avatar", 5)) return apiError("Too many picture updates.", 429)
  const input = z.object({ image: z.string().max(700000).regex(/^[A-Za-z0-9+/]+={0,2}$/).nullable() }).strict().safeParse(await readJson(request, 710000))
  if (!input.success) return apiError("Choose an image under 500 KB.", 400)
  let avatar: string | null = null
  if (input.data.image) {
    try {
      const file = Buffer.from(input.data.image, "base64")
      if (file.length > 512000) return apiError("Choose an image under 500 KB.", 400)
      const image = sharp(file, { limitInputPixels: 16000000, failOn: "error" })
      const info = await image.metadata()
      if (!["jpeg", "png", "webp"].includes(info.format ?? "")) return apiError("Use JPEG, PNG or WebP.", 400)
      // Re-encode pixels, stripping embedded metadata and any original file payload.
      const pixels = await image.rotate().resize(128, 128, { fit: "cover" }).webp({ quality: 80 }).toBuffer()
      avatar = "data:image/webp;base64," + pixels.toString("base64")
    } catch { return apiError("That image could not be decoded.", 400) }
  }
  await prisma.user.updateMany({ where: { id: user.id, isActive: true, isBanned: false }, data: { avatar } })
  return new NextResponse(null, { status: 204 })
}
