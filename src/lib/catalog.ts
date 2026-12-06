import { randomInt } from "node:crypto"
import { readFileSync, statSync } from "node:fs"
import { resolve } from "node:path"
import { z } from "zod"
import { hydrateTitle, readyTitleIdentities, titleIsReady } from "./metadata-store"
import { archive } from "./archive"
import { catalogSyncStatus, liveCatalogVersion, liveCatalogTitles } from "./catalog-sync"
import { appleAvailability, tvmazeChannel, watchmodeAvailability, streamingAvailability } from "./watch-sources"
import { catalogGenres, genreNames, genres, titleGenres, type Availability, type Title, type TitleType } from "./titles"

const tmdbId = z.number().int().min(1).max(2_147_483_647)
const titleType = z.enum(["movie", "tv"])
export const titleKeySchema = z.object({
  type: titleType,
  tmdbId,
  imdbId: z.string().regex(/^tt\d{7,10}$/).optional(), // Accept old shared links only.
})
const yearSchema = z.number().int().min(1920).max(new Date().getFullYear() + 1)
export const rollSchema = z.object({
  type: titleType,
  genre: z.enum(catalogGenres).optional(),
  genreId: z.number().int().positive().optional(),
  year: yearSchema.optional(),
  decade: yearSchema.refine((value) => value % 10 === 0).optional(),
  minRating: z.number().min(0).max(10).optional(),
  exclude: tmdbId.optional(),
  recent: z.array(tmdbId).max(50).optional(),
  readyOnly: z.boolean().optional(),
}).strict().refine((value) => !value.genreId || genres[value.type].some(([id]) => id === value.genreId), {
  message: "That genre is unavailable for this format.",
}).refine((value) => !(value.year && value.decade) && !(value.genre && value.genreId), {
  message: "Choose one value for each filter.",
})
type Filters = z.infer<typeof rollSchema>

const aliases: Record<string, string[]> = {
  "Science Fiction": ["Sci-Fi"], "Sci-Fi & Fantasy": ["Sci-Fi", "Fantasy"],
  "Action & Adventure": ["Action", "Adventure"], "War & Politics": ["War"],
  Reality: ["Reality-TV"], Musical: ["Music"], "Film-Noir": ["Film-Noir"],
  "Talk": ["Talk-Show"], "Kids": ["Family"], "Children": ["Family"],
}
function normalize(tags: string[]) {
  return [...new Set(tags.flatMap((tag) => aliases[tag] ?? [tag]))]
}
function matches(title: Title, filters: Filters) {
  const tags = titleGenres(title)
  const genre = filters.genre ?? (filters.genreId ? genreNames(filters.type, [filters.genreId])[0] : undefined)
  return title.tmdbId !== filters.exclude
    && (!genre || normalize([genre]).some((tag) => tags.includes(tag)))
    && (!filters.year || title.year === filters.year)
    && (!filters.decade || (title.year !== null && title.year >= filters.decade && title.year < filters.decade + 10))
    && (filters.minRating === undefined || (title.rating !== null && title.rating >= filters.minRating))
}

function independentRating(item: Title): Title {
  return item.ratingSource?.startsWith("TMDB") ? { ...item, rating: null, ratingSource: undefined, voteCount: undefined, posterPath: null, backdropPath: null } : item
}
const cache = new Map<TitleType, { stamp: string; items: Title[]; byId: Map<number, Title>; rated: number }>()
const baseCache = new Map<TitleType, { stamp: number; items: Title[] }>()
function localTitles(type: TitleType): Title[] {
  const file = resolve("db/discovery", type === "movie" ? "movies.json" : "tv.json")
  const baseStamp = statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0
  const stamp = baseStamp + ":" + liveCatalogVersion(type)
  const cached = cache.get(type)
  if (cached?.stamp === stamp) return cached.items
  let base = baseCache.get(type)
  if (!base || base.stamp !== baseStamp) {
    base = { stamp: baseStamp, items: baseStamp ? JSON.parse(readFileSync(file, "utf8")) as Title[] : [] }
    baseCache.set(type, base)
  }
  const items = base.items
  const byId = new Map(items.map((item) => [item.tmdbId, item]))
  const byName = new Set(items.map((item) => item.title.toLowerCase() + ":" + item.year))
  // Keep old title keys available without using archival audience scores or artwork.
  for (const item of archive.filter(item => item.type === type)) {
    if (!byId.has(item.tmdbId) && !byName.has(item.title.toLowerCase() + ":" + item.year)) {
      byId.set(item.tmdbId, { ...item, rating: null, ratingSource: undefined, voteCount: undefined, posterPath: null, backdropPath: null })
    }
  }
  const live = liveCatalogTitles(type).map(independentRating)
  // Merge metadata by source identifier; never discard an existing real rating
  // when a metadata-only source supplies no audience rating.
  for (const item of live.filter(t => t.tmdbId < 1_000_000_000 || type === "tv")) {
    const existing = byId.get(item.tmdbId)
    byId.set(item.tmdbId, existing ? { ...existing, ...item,
      rating: item.rating ?? existing.rating, ratingSource: item.rating === null ? existing.ratingSource : item.ratingSource,
      voteCount: item.rating === null ? existing.voteCount : item.voteCount,
      posterPath: item.posterPath ?? existing.posterPath, backdropPath: item.backdropPath ?? existing.backdropPath,
      overview: existing.overview ?? item.overview, genres: normalize([...titleGenres(existing), ...titleGenres(item)]) } : item)
  }
  if (type === "movie") {
    const names = new Map([...byId.values()].map(item => [item.title.toLowerCase() + ":" + item.year, item.tmdbId]))
    for (const item of live.filter(t => t.tmdbId >= 1_000_000_000)) {
      const key = item.title.toLowerCase() + ":" + item.year
      const existingId = names.get(key)
      if (existingId === undefined) { byId.set(item.tmdbId, item); names.set(key, item.tmdbId) }
      else {
        const existing = byId.get(existingId)!
        byId.set(existingId, { ...existing, releaseDate: existing.releaseDate ?? item.releaseDate, overview: existing.overview ?? item.overview,
          genres: normalize([...titleGenres(existing), ...titleGenres(item)]) })
      }
    }
  }
  const result = [...byId.values()].filter((item) => !titleGenres(item).includes("Adult")).map((item) => ({ ...item, genres: normalize(titleGenres(item)) }))
  cache.set(type, { stamp, items: result, byId: new Map(result.map(item => [item.tmdbId, item])), rated: result.filter(item => item.rating !== null).length })
  return result
}

export function catalogMetadataSnapshot(type: TitleType) {
  const titles = localTitles(type)
  return { titles, signature: cache.get(type)?.stamp ?? "" }
}

function sample<T>(items: T[], limit: number) {
  const result = items.slice()
  const size = Math.min(limit, result.length)
  for (let index = 0; index < size; index++) {
    const swap = randomInt(index, result.length)
    ;[result[index], result[swap]] = [result[swap], result[index]]
  }
  return result.slice(0, size)
}
function pickPool(items: Title[], filters: Filters) {
  const matching = items.filter((title) => matches(title, filters))
  const recent = new Set(filters.recent ?? [])
  const fresh = matching.filter((title) => !recent.has(title.tmdbId))
  const pool = fresh.length ? fresh : matching
  const size = Math.min(15, pool.length)
  for (let i = 0; i < size; i++) {
    const j = randomInt(i, pool.length)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, size)
}

// Every discovery surface uses the same eligibility rule. Keep the full catalog for backfill and old saves.
const readyCatalog = new Map<TitleType, { source: Map<number, Title>; identities: Map<number, string>; items: Title[] }>()
function readyTitles(type: TitleType) {
  localTitles(type)
  const byId = cache.get(type)!.byId
  const identities = readyTitleIdentities(type)
  const cached = readyCatalog.get(type)
  if (cached?.source === byId && cached.identities === identities) return cached.items
  // Iterate downloaded records rather than scan the entire catalog on each roll.
  const result: Title[] = []
  for (const [id, identity] of identities) {
    const title = byId.get(id)
    if (title && JSON.stringify([title.title, title.year]) === identity) result.push(title)
  }
  readyCatalog.set(type, { source: byId, identities, items: result })
  return result
}

export function hasCompleteMetadata(title: Title) {
  return !!title.posterPath && !!title.overview?.trim() && titleIsReady(title)
}

export async function rollCandidates(filters: Filters) {
  const picks = pickPool(readyTitles(filters.type), filters).map(hydrateTitle).filter(title => !!title.posterPath && !!title.overview?.trim())
  if (!picks.length) return null
  return { title: picks[0], candidates: picks }
}
export async function popularTitles(type: TitleType) {
  const items = readyTitles(type)
  const popular = sample(items.filter(item => (item.rating ?? 0) >= 7.5 && (type === "tv" || (item.voteCount ?? 0) >= 500)), 12)
  if (popular.length === 12) return popular.map(hydrateTitle)
  const featured = new Set(popular.map(item => item.tmdbId))
  return [...popular, ...sample(items.filter(item => !featured.has(item.tmdbId)), 12 - popular.length)].map(hydrateTitle)
}

// Rank exact names first, then prefixes and partial matches. Limit the response
// so a broad search cannot send the entire catalog to the browser.
const searchKey = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
export function searchTitles(type: TitleType, query: string, page: number, year?: number) {
  const term = searchKey(query)
  if (!term) return { items: [], total: 0, page, hasMore: false }
  const found = readyTitles(type).flatMap(title => {
    if (year && title.year !== year) return []
    const name = searchKey(title.title)
    const rank = name === term ? 0 : name.startsWith(term) ? 1 : name.includes(term) ? 2 : -1
    return rank < 0 ? [] : [{ title, rank }]
  }).sort((a, b) => a.rank - b.rank || (b.title.voteCount ?? 0) - (a.title.voteCount ?? 0) || (b.title.rating ?? -1) - (a.title.rating ?? -1) || a.title.tmdbId - b.title.tmdbId)
  const size = 24
  return { items: found.slice((page - 1) * size, page * size).map(row => hydrateTitle(row.title)), total: found.length, page, hasMore: found.length > page * size }
}

export function latestTitles(type: TitleType) {
  const today = new Date().toISOString().slice(0, 10)
  const currentYear = Number(today.slice(0, 4))
  return readyTitles(type).filter(item => item.year !== null && item.year >= currentYear - 1 && item.year <= currentYear && (!item.releaseDate || item.releaseDate <= today))
    .sort((a, b) => (b.releaseDate ?? b.year + "-01-01").localeCompare(a.releaseDate ?? a.year + "-01-01") || Number(!!b.posterPath) - Number(!!a.posterPath) || (b.rating ?? -1) - (a.rating ?? -1))
    .slice(0, 12).map(hydrateTitle)
}
export async function findTitle(type: TitleType, id: number, legacyImdb?: string): Promise<Title | null> {
  void legacyImdb // Compatibility with old shared URLs; never queries IMDb.
  localTitles(type)
  const local = cache.get(type)!.byId.get(id)
  if (local) return hydrateTitle(local)
  const live = liveCatalogTitles(type).find(item => item.tmdbId === id)
  const legacy = archive.find(item => item.type === type && item.tmdbId === id)
  if (live) return hydrateTitle(independentRating(live))
  if (legacy) return hydrateTitle(independentRating({ ...legacy, ratingSource: "TMDB (archive)" }))
  // Older saves can outlive a catalog refresh. They still resolve without an external ID service.
  const stored = await import("./library").then(({ storedTitle }) => storedTitle(type, id))
  return stored ? hydrateTitle(independentRating(stored)) : null
}

export function catalogOptions() {
  const types = ["movie", "tv"] as const
  return Object.fromEntries(types.map((type) => {
    const items = readyTitles(type)
    const tags = new Set(items.flatMap(titleGenres))
    const decades = [...new Set(items.flatMap((item) => item.year ? [Math.floor(item.year / 10) * 10] : []))].filter((year) => year >= 1920).sort((a,b) => b-a).map(String)
    const years = [...new Set(items.flatMap(item => item.year && item.year >= 1920 && item.year <= new Date().getFullYear() + 1 ? [item.year] : []))].sort((a, b) => b - a).map(String)
    return [type, { genres: catalogGenres.filter((name) => tags.has(name)), decades, years }]
  })) as Record<TitleType, { genres: string[]; decades: string[]; years: string[] }>
}
export function catalogStats() {
  const movie = localTitles("movie")
  const tv = localTitles("tv")
  const sync = catalogSyncStatus()
  const lastSync = sync.sources.filter(source => source.enabled).map(source => source.succeeded).filter((value): value is string => !!value).sort().at(-1) ?? null
  return { movies: movie.length, tv: tv.length, readyMovies: readyTitles("movie").length, readyTV: readyTitles("tv").length, ratedMovies: cache.get("movie")!.rated, ratedTV: cache.get("tv")!.rated, live: sync.freshness === "current", autoSync: sync.enabled, lastSync, freshness: sync.freshness }
}

const watchCache = new Map<string, { expires: number; value: Promise<Availability | null> }>()
export async function getAvailability(type: TitleType, id: number, region: string): Promise<Availability | null> {
  const key = `${type}:${id}:${region}`
  const now = Date.now()
  const cached = watchCache.get(key)
  if (cached && cached.expires > now) return cached.value
  // Cache pending requests as well as completed ones so repeated clicks share upstream work.
  if (watchCache.size >= 1000) watchCache.delete(watchCache.keys().next().value!)
  const value = (async (): Promise<Availability | null> => {
    const title = await findTitle(type, id)
    if (!title) return null
    const searchUrl = "https://www.justwatch.com/" + region.toLowerCase() + "/search?" + new URLSearchParams({ q: title.title })
    const [watchmode, streaming, apple, channel] = await Promise.allSettled([
      watchmodeAvailability(title, region),
      streamingAvailability(title, region),
      type === "movie" ? appleAvailability(title, region) : null,
      type === "tv" && id >= 1_000_000_000 ? tvmazeChannel(id - 1_000_000_000) : undefined,
    ])
    const originalChannel = channel.status === "fulfilled" ? channel.value : undefined
    const result: Availability = { region, link: searchUrl, streaming: [], rent: [], buy: [], free: [], ads: [], sources: [], sourceStatus: [] }
    for (const [source, outcome, configured, applicable] of [
      ["Watchmode", watchmode, !!process.env.WATCHMODE_API_KEY?.trim(), !!title.year],
      ["Streaming Availability API", streaming, !!(process.env.STREAMING_AVAILABILITY_API_KEY?.trim() || process.env.STREAMING_AVAILABILITY_RAPIDAPI_KEY?.trim()), !!title.year],
      ["Apple iTunes Search API", apple, true, type === "movie" && !!title.year],
    ] as const) {
      const offers = outcome.status === "fulfilled" ? outcome.value : null
      result.sourceStatus!.push({ name: source, state: !configured ? "not configured" : !applicable ? "not applicable" : outcome.status === "rejected" || !offers ? "unavailable" : "checked" })
      if (!offers) continue
      result.sources!.push(source)
      for (const group of ["streaming", "rent", "buy", "free", "ads"] as const) {
        const rows = group in offers ? (offers as Partial<Availability>)[group] ?? [] : []
        const merged = result[group] ?? []
        for (const row of rows) {
          const index = merged.findIndex(p => p.name.toLowerCase() === row.name.toLowerCase())
          if (index < 0) merged.push(row)
          else if ((!merged[index].url && row.url) || (row.url && row.currency && row.price !== undefined && merged[index].price === undefined)) merged[index] = row
        }
        result[group] = merged
      }
    }
    if (originalChannel) result.sources!.push("TVmaze")
    return { ...result, searchUrl, originalChannel, checkedAt: new Date().toISOString() }
  })()
  watchCache.set(key, { expires: now + 5 * 60_000, value })
  return value
}
