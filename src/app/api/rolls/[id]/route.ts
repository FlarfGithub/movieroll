import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { allowMutation, apiError } from "@/lib/http"
export async function DELETE(_request: Request, { params }: RouteContext<"/api/rolls/[id]">) {
  const user = await currentUser()
  if (!user) return apiError("Sign in to remove activity.", 401)
  if (!allowMutation(user.id, "roll-delete")) return apiError("Too many updates. Try again in a minute.", 429)
  await prisma.roll.deleteMany({ where: { id: (await params).id, userId: user.id } })
  return new NextResponse(null, { status: 204 })
}
