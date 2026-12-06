import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { pageNumber } from "@/lib/http"
import { activity } from "@/lib/library"

export async function GET(request: Request) {
  const user = await currentUser()
  const params = new URL(request.url).searchParams
  const result = await activity(user?.id, undefined, params.get("following") === "1", pageNumber(params.get("page")))
  return NextResponse.json(result.items, { headers: { "X-Has-Next": String(result.hasNext) } })
}
