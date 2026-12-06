import { updateLike } from "@/lib/likes"

export async function POST(request: Request, { params }: RouteContext<"/api/rolls/[id]/like">) {
  return updateLike(request, "roll", (await params).id)
}
