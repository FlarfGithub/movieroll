import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { rollCandidates, rollSchema } from "@/lib/catalog"
import { takeAttempt } from "@/lib/credentials"
import { prisma } from "@/lib/db"
import { apiError, readJson } from "@/lib/http"
import { storeTitle } from "@/lib/library"
import { titleGenres } from "@/lib/titles"

export async function POST(request: Request) {
  const result = rollSchema.safeParse(await readJson(request))
  if (!result.success) return apiError("Choose valid filters and try again.", 400)
  if (!takeAttempt("rolls:all", 180, 60_000)) return apiError("Too many rolls. Try again in a minute.", 429)

  let roll
  try {
    roll = await rollCandidates(result.data)
  } catch {
    return apiError("The discovery catalog is temporarily unavailable. Try spinning again in a moment.", 503)
  }
  if (!roll) return apiError(result.data.exclude ? "No other ready picks matched. Try changing a filter." : "No ready titles match those filters yet. Try broadening your search while the library downloads.", 404)

  const { title } = roll
  let recorded = false
  let historyError = false
  try {
    const user = await currentUser()
    if (user) {
      const relation = await storeTitle(title)
      await prisma.roll.create({ data: {
        ...relation, userId: user.id, title: title.title, posterPath: title.posterPath, overview: title.overview,
        rating: title.rating, year: title.year, genres: JSON.stringify(titleGenres(title)),
      } })
      recorded = true
    }
  } catch {
    historyError = true
  }
  return NextResponse.json({ ...roll, recorded, historyError })
}
