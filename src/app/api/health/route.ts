import { NextResponse } from "next/server"
import { catalogStats } from "@/lib/catalog"
import { prisma } from "@/lib/db"

export async function GET() {
  try {
    await prisma.user.findFirst({ select: { id: true } })
    const catalog = catalogStats()
    if (!catalog.movies || !catalog.tv) throw new Error("Catalog unavailable")
    return NextResponse.json({ status: "ok", catalog }, { headers: { "Cache-Control": "no-store" } })
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } })
  }
}
