import { updateLike } from "@/lib/likes"
export async function POST(request: Request, { params }: RouteContext<"/api/posts/[id]/like">) {
  return updateLike(request, "post", (await params).id)
}
