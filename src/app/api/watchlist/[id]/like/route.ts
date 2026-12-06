import { updateLike } from "@/lib/likes"

export async function POST(request: Request, { params }: RouteContext<"/api/watchlist/[id]/like">) {
  return updateLike(request, "watchlist", (await params).id)
}
