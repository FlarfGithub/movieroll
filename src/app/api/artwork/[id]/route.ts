import { readArtwork } from "@/lib/metadata-store"
export async function GET(_request: Request, { params }: RouteContext<"/api/artwork/[id]">) {
  const bytes = readArtwork((await params).id)
  if (!bytes) return new Response(null, { status: 404 })
  return new Response(bytes, { headers: { "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" } })
}
