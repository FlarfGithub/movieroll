import sharp from "sharp"
import { catalogMetadataSnapshot } from "./catalog"
import { getMovieMetadata } from "./movie-metadata"
import { claimMetadata, finishMetadata, existingArtwork, queueMetadata, readTitleMetadata, saveArtwork, type MetadataJob } from "./metadata-store"
import { posterUrl, type MovieMetadata } from "./titles"

const userAgent = "MovieRoll/1.0 (independent film and television discovery catalog)"
let running = false
let started = false
let cycle = 0
const artworkCooldown = new Map<string, number>()

async function downloadArtwork(path: string | null | undefined) {
  const local = existingArtwork(path)
  if (local) return local
  const url = posterUrl(path)
  if (!url || !url.startsWith("https://")) return null
  const origin = new URL(url).origin
  if ((artworkCooldown.get(origin) ?? 0) > Date.now()) throw new Error("Artwork source is cooling down")
  // Fixed source allowlist, no redirects, bounded download and decoded pixel count.
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error", headers: { "User-Agent": userAgent, Accept: "image/jpeg,image/png,image/webp" } })
  if (response.status === 429 || response.status === 503) {
    const header = response.headers.get("retry-after")
    const delay = header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header ?? "") - Date.now()
    artworkCooldown.set(origin, Date.now() + Math.max(60_000, Number.isFinite(delay) ? delay : 0))
  }
  if (!response.ok || !response.body) throw new Error("Artwork source HTTP " + response.status)
  if (!/^image\/(?:jpeg|png|webp)(?:;|$)/i.test(response.headers.get("content-type") ?? "")) throw new Error("Unexpected artwork format")
  const limit = 4 * 1024 * 1024
  if (Number(response.headers.get("content-length")) > limit) { await response.body.cancel(); throw new Error("Artwork is too large") }
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) throw new Error("Artwork is too large")
      chunks.push(value)
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock() }
  const image = sharp(Buffer.concat(chunks), { limitInputPixels: 20000000, failOn: "error" })
  const info = await image.metadata()
  if (!["jpeg", "png", "webp"].includes(info.format ?? "")) throw new Error("Unsupported artwork")
  const bytes = await image.rotate().resize(360, 540, { fit: "inside", withoutEnlargement: true }).webp({ quality: 76 }).toBuffer()
  return saveArtwork(bytes)
}

async function processJob(job: MetadataJob) {
  const { title } = job
  const old = readTitleMetadata(title.type, title.tmdbId, title)
  const knownTV = title.type === "tv" && title.tmdbId >= 1_000_000_000
  const sourceUrl = knownTV ? "https://www.tvmaze.com/shows/" + (title.tmdbId - 1_000_000_000) : null
  let metadata: MovieMetadata = {
    overview: (knownTV ? title.overview?.trim() || old?.overview : old?.overview || title.overview) ?? null,
    posterPath: old?.posterPath ?? null,
    source: knownTV ? "TVmaze" : old?.source ?? null,
    sourceUrl: knownTV ? sourceUrl : old?.sourceUrl ?? null,
    artworkSource: old?.artworkSource, artworkSourceUrl: old?.artworkSourceUrl, remoteArtwork: old?.remoteArtwork,
  }
  let failed = false
  let remote = title.posterPath ?? old?.remoteArtwork
  let artworkSource = knownTV ? "TVmaze" : old?.artworkSource
  let artworkSourceUrl = sourceUrl ?? old?.artworkSourceUrl
  let alternate: string | null | undefined
  let alternateSource: string | undefined
  let alternateSourceUrl: string | undefined
  try {
    if (!knownTV || !metadata.overview || (!remote && !metadata.posterPath)) {
      const found = await getMovieMetadata(title)
      if (found.overview) metadata = { ...metadata, overview: found.overview, source: found.source, sourceUrl: found.sourceUrl }
      if (found.posterPath) {
        remote = found.posterPath
        alternate = found.alternatePoster
        alternateSource = found.alternateArtworkSource
        alternateSourceUrl = found.alternateArtworkSourceUrl
        artworkSource = found.artworkSource ?? found.source ?? undefined
        artworkSourceUrl = found.artworkSourceUrl ?? found.sourceUrl ?? undefined
      }
    }
  } catch { failed = true }
  if (remote && (!metadata.posterPath || old?.remoteArtwork !== remote)) {
    try {
      const downloaded = await downloadArtwork(remote)
      if (downloaded) {
        metadata.posterPath = downloaded
        metadata.remoteArtwork = remote
        metadata.artworkSource = artworkSource ?? metadata.source ?? undefined
        metadata.artworkSourceUrl = artworkSourceUrl ?? metadata.sourceUrl ?? undefined
      } else if (!metadata.posterPath) { failed = true }
    } catch {
      failed = true
    }
  }
  if (alternate && !metadata.posterPath) try {
    const downloaded = await downloadArtwork(alternate)
    if (downloaded) {
      metadata.posterPath = downloaded
      metadata.remoteArtwork = alternate
      metadata.artworkSource = alternateSource
      metadata.artworkSourceUrl = alternateSourceUrl
    }
  } catch { failed = true }
  finishMetadata(job, metadata, failed)
}

export async function runMetadataBatch() {
  if (running) return
  running = true
  try {
    for (const type of ["movie", "tv"] as const) {
      const { titles, signature } = catalogMetadataSnapshot(type)
      queueMetadata(type, titles, signature)
    }
    // A bounded batch leaves room for catalog refreshes and respects source quotas.
    // Periodically process oldest jobs too, so obscure titles are never starved.
    const order = ++cycle % 5 === 0 ? "oldest" : cycle % 2 === 0 ? "newest" : "popular"
    const jobs = [...claimMetadata("movie", 2, order), ...claimMetadata("tv", 4, order)]
    const results = await Promise.allSettled(jobs.map(processJob))
    for (const result of results) if (result.status === "rejected") console.error("Metadata job:", result.reason instanceof Error ? result.reason.message : "failed")
  } finally { running = false }
}

export function startMetadataWorker() {
  if (started || process.env.METADATA_SYNC_DISABLED === "1" || (process.env.CATALOG_SYNC_DISABLED === "1" && process.env.METADATA_SYNC_DISABLED !== "0")) return
  started = true
  const tick = () => { void runMetadataBatch().catch(error => console.error("Metadata backfill:", error instanceof Error ? error.message : "failed")) }
  const first = setTimeout(tick, 1500)
  first.unref()
  const timer = setInterval(tick, 15000)
  timer.unref()
}
