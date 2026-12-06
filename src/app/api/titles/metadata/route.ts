import { NextResponse } from "next/server"
import { findTitle, titleKeySchema } from "@/lib/catalog"
import { storedMetadata } from "@/lib/metadata-store"
import { apiError } from "@/lib/http"

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const parsed = titleKeySchema.safeParse({ type: params.get("type"), tmdbId: Number(params.get("tmdbId")) })
  if (!parsed.success) return apiError("Choose a valid title.", 400)
  const name = params.get("name")
  const year = params.get("year")
  if ((name === null) !== (year === null) || (name !== null && (!name.trim() || name.length > 500)) || (year !== null && year !== "" && !/^\d{1,4}$/.test(year))) return apiError("Choose a valid title identity.", 400)
  const title = await findTitle(parsed.data.type, parsed.data.tmdbId)
  if (!title) return apiError("Title not found.", 404)
  // Saved titles can outlive a catalog entry; don't attach a different release.
  if (name !== null && (name !== title.title || year !== (title.year === null ? "" : String(title.year)))) return apiError("Title not found.", 404)
  // Read only from disk. Provider requests belong to the catalog worker.
  return NextResponse.json(storedMetadata(title))
}
