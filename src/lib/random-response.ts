import { NextResponse } from "next/server"
import { rollCandidates, rollSchema } from "./catalog"
import { takeAttempt } from "./credentials"
import { apiError } from "./http"
import { posterUrl, titleGenres, type TitleType } from "./titles"

export async function randomResponse(request: Request, type: TitleType) {
  const query = new URL(request.url).searchParams
  const number = (name: string) => {
    const value = query.get(name)
    return value !== null && value !== "" && value !== "none" ? Number(value) : undefined
  }
  const filters = rollSchema.safeParse({ type, genreId: number("genreId"), year: number("year"), decade: number("decade"), minRating: number("minRating"), exclude: number("exclude"), genre: query.get("genre") ?? undefined })
  if (!filters.success) return apiError("Choose valid filters and try again.", 400)
  if (!takeAttempt("rolls:all", 180, 60_000)) return apiError("Too many rolls. Try again in a minute.", 429)
  try {
    const roll = await rollCandidates(filters.data)
    if (!roll) return apiError("No ready titles matched those filters. Try broadening your search.", 404)
    const { title } = roll
    return NextResponse.json({
      ...title,
      id: type === "movie" ? String(title.tmdbId) : title.tmdbId,
      name: type === "tv" ? title.title : undefined,
      posterPath: posterUrl(title.posterPath, "w500"),
      backdropPath: posterUrl(title.backdropPath, "w1280"),
      genres: titleGenres(title),
      voteAverage: title.rating,
      availabilityUrl: "/api/titles/availability?" + new URLSearchParams({ type, tmdbId: String(title.tmdbId), region: "US" }),
    })
  } catch {
    return apiError("The discovery catalog is temporarily unavailable.", 503)
  }
}
