import { NextResponse } from "next/server"
import { currentUser } from "@/lib/auth"
import { allowMutation, apiError } from "@/lib/http"
import { catalogSyncStatus, refreshCatalog } from "@/lib/catalog-sync"
import { metadataProgress } from "@/lib/metadata-store"
import { catalogStats, catalogMetadataSnapshot } from "@/lib/catalog"

export const runtime = "nodejs"

function libraryProgress() {
  return metadataProgress({ movie: catalogMetadataSnapshot("movie").titles, tv: catalogMetadataSnapshot("tv").titles })
}

export async function GET() {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  return NextResponse.json({ ...catalogSyncStatus(), totals: catalogStats(), metadata: libraryProgress() }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST() {
  const user = await currentUser()
  if (!user?.isAdmin) return apiError("Administrator access is required.", user ? 403 : 401)
  if (!allowMutation(user.id, "catalog", 6)) return apiError("Too many refresh requests. Try again in a minute.", 429)
  const status = catalogSyncStatus()
  if (!status.enabled) return apiError("Live catalog updates are disabled on this server.", 503)
  if (!status.running) void refreshCatalog().catch(error => console.error("Catalog update failed:", error instanceof Error ? error.message : "Unknown failure"))
  return NextResponse.json({ ...catalogSyncStatus(), totals: catalogStats(), metadata: libraryProgress() }, { status: 202, headers: { "Cache-Control": "no-store" } })
}
