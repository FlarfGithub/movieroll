import { randomResponse } from "@/lib/random-response"

export function GET(request: Request) {
  return randomResponse(request, "movie")
}
