import { NextResponse } from "next/server"
import { genres } from "@/lib/titles"

export function GET(request: Request) {
  const type = new URL(request.url).searchParams.get("type")
  const choices = type === "tv" ? genres.tv : genres.movie
  return NextResponse.json(choices.map(([id, name]) => ({ id, name })))
}
