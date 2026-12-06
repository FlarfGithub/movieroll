import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { catalogGenres, type Title, type TitleType } from "./titles.ts"

const minute = 60_000
const interval = 10 * minute
const drainInterval = 2 * minute
const disabled = () => process.env.CATALOG_SYNC_DISABLED === "1"
const file = () => resolve(/*turbopackIgnore: true*/ process.env.CATALOG_SYNC_FILE || "db/discovery/live.json")
const keys = ["tvmaze", "wikimedia"] as const
type Source = typeof keys[number]
type SourceState = { attempted: string | null; succeeded: string | null; error: string | null; retryAt?: string | null; added: number; updated: number; checked: number }
type State = {
  titles: Record<string, Title>;
  revisions: Record<TitleType, number>;
  sources: Record<Source, SourceState>;
  tvCheckpoint: number;
  tvQueue: [number, number][];
  tvSeen: Record<string, number>;
  wikiYear: number;
  wikiCursor: string | null;
}
const blankSource = (): SourceState => ({ attempted: null, succeeded: null, error: null, added: 0, updated: 0, checked: 0 })
const empty = (): State => ({ titles: {}, revisions: { movie: 0, tv: 0 }, sources: { tvmaze: blankSource(), wikimedia: blankSource() }, tvCheckpoint: 0, tvQueue: [], tvSeen: {}, wikiYear: new Date().getUTCFullYear(), wikiCursor: null })

type Runtime = { running: boolean; scheduled: boolean; next: string | null; cache?: { path: string; stamp: number; state: State } }
const globalRuntime = globalThis as typeof globalThis & { movieRollCatalogSync?: Runtime }
const runtime = globalRuntime.movieRollCatalogSync ??= { running: false, scheduled: false, next: null }

function liveCatalogStamp() { return statSync(/*turbopackIgnore: true*/ file(), { throwIfNoEntry: false })?.mtimeMs ?? 0 }
function readState(): State {
  const path = file()
  const stamp = liveCatalogStamp()
  if (runtime.cache?.path === path && runtime.cache.stamp === stamp) return runtime.cache.state
  const state = stamp ? JSON.parse(readFileSync(/*turbopackIgnore: true*/ path, "utf8")) as State : empty()
  state.revisions ??= { movie: 0, tv: 0 }
  state.tvSeen ??= {}
  runtime.cache = { path, stamp, state }
  return state
}
function save(state: State) {
  const path = file()
  mkdirSync(dirname(path), { recursive: true })
  const temporary = path + "." + randomUUID() + ".tmp"
  // Readers should see either the previous snapshot or the complete new one.
  writeFileSync(temporary, JSON.stringify(state), "utf8")
  renameSync(temporary, path)
  runtime.cache = { path, stamp: liveCatalogStamp(), state }
}
export function liveCatalogTitles(type: TitleType) { return Object.values(readState().titles).filter(t => t.type === type) }
export function liveCatalogVersion(type: TitleType) { return readState().revisions[type] }

export type CatalogFreshness = "disabled" | "pending" | "current" | "partial" | "stale"

export function sourceIsFresh(source: Pick<SourceState, "succeeded" | "error">, now = Date.now()) {
  const age = now - Date.parse(source.succeeded ?? "")
  // Allow three normal refresh intervals before the saved snapshot becomes stale.
  return !source.error && age >= 0 && age <= 3 * interval
}

export function catalogFreshness(enabled: boolean, sources: SourceState[], now = Date.now()): CatalogFreshness {
  if (!enabled) return "disabled"
  const fresh = sources.filter(source => sourceIsFresh(source, now)).length
  if (sources.length && fresh === sources.length) return "current"
  if (fresh > 0) return "partial"
  return sources.some(source => source.succeeded || source.error) ? "stale" : "pending"
}

export function catalogSyncStatus() {
  const state = readState()
  const freshness = catalogFreshness(!disabled(), keys.map(key => state.sources[key]))
  return { enabled: !disabled(), running: runtime.running, next: runtime.next, pendingTV: state.tvQueue.length,
    freshness,
    indexedMovies: Object.values(state.titles).filter(t => t.type === "movie").length,
    indexedTV: Object.values(state.titles).filter(t => t.type === "tv").length,
    sources: keys.map(key => ({ key, enabled: true, ...state.sources[key], retryAt: state.sources[key].retryAt ?? null, fresh: sourceIsFresh(state.sources[key]) })) }
}

const userAgent = "MovieRoll/1.0 (independent film and television discovery catalog)"
export function providerRetryAt(retryAfter: string | null, now = Date.now()) {
  const requested = retryAfter && /^\d+$/.test(retryAfter.trim()) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter ?? "")
  // Even an absent or malformed header must not cause another immediate request.
  const time = Math.max(now + interval, Number.isFinite(requested) && requested <= 8.64e15 ? requested : 0)
  return new Date(time).toISOString()
}
export function sourceCanRefresh(source: Pick<SourceState, "retryAt" | "attempted">, cadence: number, force = false, now = Date.now()) {
  if (source.retryAt && Date.parse(source.retryAt) > now) return false
  const attempted = Date.parse(source.attempted ?? "")
  return force || !Number.isFinite(attempted) || now - attempted >= cadence
}
class UpstreamError extends Error {
  readonly retryAt: string | null
  constructor(message: string, retryAt: string | null) { super(message); this.retryAt = retryAt }
}
async function json<T>(url: URL | string, headers: Record<string, string> = {}, allow404 = false): Promise<T | null> {
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000), headers: { Accept: "application/json", "User-Agent": userAgent, ...headers } })
  if (allow404 && response.status === 404) return null
  if (!response.ok) throw new UpstreamError(new URL(url).hostname + " returned HTTP " + response.status,
    response.status === 429 || response.status === 503 ? providerRetryAt(response.headers.get("retry-after")) : null)
  return response.json() as Promise<T>
}
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const dateYear = (date: string | null | undefined) => Number(date?.slice(0, 4)) || null
function validDate(date: string | null | undefined) { return !!date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) }
const strip = (text: string | null | undefined) => text?.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim().slice(0, 3600) || null
function upsert(state: State, source: Source, title: Title) {
  const key = title.type + ":" + title.tmdbId
  const old = state.titles[key]
  const merged: Title = old ? { ...old, ...title,
    posterPath: title.posterPath ?? old.posterPath, backdropPath: title.backdropPath ?? old.backdropPath,
    overview: source === "wikimedia" ? old.overview ?? title.overview : title.overview ?? old.overview,
    releaseDate: title.releaseDate ?? old.releaseDate,
    rating: title.rating ?? old.rating, ratingSource: title.rating === null ? old.ratingSource : title.ratingSource,
    voteCount: title.rating === null ? old.voteCount : title.voteCount,
    genreIds: title.genreIds.length ? title.genreIds : old.genreIds,
    genres: [...new Set([...(old.genres ?? []), ...(title.genres ?? [])])],
  } : title
  if (old && JSON.stringify(old) === JSON.stringify(merged)) return
  state.titles[key] = merged
  state.revisions[title.type]++
  state.sources[source][old ? "updated" : "added"]++
}

type MazeShow = { id: number; name: string; premiered: string | null; rating?: { average?: number | null }; genres?: string[]; type?: string; image?: { medium?: string }; summary?: string }
function mazeTitle(show: MazeShow): Title | null {
  const year = dateYear(show.premiered)
  if (!Number.isSafeInteger(show.id) || show.id <= 0 || show.id >= 1_000_000_000 || !show.name || !year || year < 1920 || year > new Date().getUTCFullYear() + 1) return null
  const tags = [...(show.genres ?? [])]
  if (show.type && ["Animation", "Documentary", "Reality", "Talk Show", "Game Show", "Sports"].includes(show.type)) tags.push(show.type)
  const aliases: Record<string, string> = { "Science-Fiction": "Sci-Fi", Children: "Family", Sports: "Sport", Reality: "Reality-TV", "Talk Show": "Talk-Show", "Game Show": "Game-Show" }
  const rating = show.rating?.average
  return { type: "tv", tmdbId: 1_000_000_000 + show.id, title: show.name, year,
    releaseDate: validDate(show.premiered) ? show.premiered! : undefined, rating: typeof rating === "number" && rating > 0 && rating <= 10 ? rating : null,
    ratingSource: "TVmaze", posterPath: show.image?.medium ?? null, backdropPath: null, overview: strip(show.summary),
    genreIds: [], genres: [...new Set(tags.map(t => aliases[t] ?? t))] }
}
async function syncTV(state: State) {
  {
    const now = Math.floor(Date.now() / 1000)
    // The updates endpoint is cached upstream. Overlap the last request by two
    // hours and deduplicate by the source's timestamps, so cached results do
    // not cause us to miss updates between refreshes.
    const checkpoint = state.tvCheckpoint ? state.tvCheckpoint - 7200 : now - 7 * 86400
    const age = now - checkpoint
    const since = age < 86400 ? "?since=day" : age < 7 * 86400 ? "?since=week" : age < 30 * 86400 ? "?since=month" : ""
    const updates = await json<Record<string, number>>("https://api.tvmaze.com/updates/shows" + since)
    if (!updates || Array.isArray(updates) || typeof updates !== "object") throw new Error("Invalid TVmaze updates response")
    const pending = new Map(state.tvQueue)
    for (const [key, timestamp] of Object.entries(updates)) {
      const id = Number(key)
      if (Number.isSafeInteger(id) && id > 0 && Number.isFinite(timestamp) && timestamp >= checkpoint && timestamp > (state.tvSeen[id] ?? 0)) pending.set(id, Math.max(timestamp, pending.get(id) ?? 0))
    }
    state.tvQueue = [...pending].sort((a, b) => b[1] - a[1] || b[0] - a[0])
    // Capture the request start, not the newest entry; overlapping timestamps avoid missed updates.
    state.tvCheckpoint = now - 5
    save(state)
  }
  const batch = state.tvQueue.slice(0, 25)
  for (const [id, timestamp] of batch) {
    const show = await json<MazeShow>("https://api.tvmaze.com/shows/" + id, {}, true)
    if (show) { const title = mazeTitle(show); if (title) upsert(state, "tvmaze", title) }
    state.sources.tvmaze.checked++
    state.tvSeen[id] = timestamp
    state.tvQueue.shift()
    // Checkpoint every five requests; runSource also persists on success or failure.
    if (state.sources.tvmaze.checked % 5 === 0) save(state)
    await sleep(600)
  }
}

type Claim = { rank?: string; mainsnak?: { datavalue?: { value?: unknown } } }
type Entity = { id?: string; labels?: { en?: { value: string } }; descriptions?: { en?: { value: string } }; claims?: Record<string, Claim[]> }
const values = (entity: Entity, property: string) => (entity.claims?.[property] ?? []).filter(c => c.rank !== "deprecated").map(c => c.mainsnak?.datavalue?.value).filter(v => v !== undefined)
const claimId = (value: unknown) => typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && /^Q\d+$/.test(value.id) ? value.id : null
const claimDate = (value: unknown) => {
  if (!value || typeof value !== "object" || !("time" in value) || typeof value.time !== "string") return null
  if ("precision" in value && typeof value.precision === "number" && value.precision < 11) return null
  const date = value.time.replace(/^\+/, "").slice(0, 10)
  return validDate(date) ? date : null
}
async function wikiEntities(ids: string[], props: string) {
  const entities: Record<string, Entity> = {}
  for (let i = 0; i < ids.length; i += 50) {
    const url = new URL("https://www.wikidata.org/w/api.php")
    url.search = new URLSearchParams({ action: "wbgetentities", ids: ids.slice(i, i + 50).join("|"), props, languages: "en", languagefallback: "1", format: "json" }).toString()
    const result = await json<{ entities?: Record<string, Entity> }>(url)
    if (!result?.entities) throw new Error("Invalid Wikidata entity response")
    Object.assign(entities, result.entities)
  }
  return entities
}
function wikiGenres(label: string) {
  const text = label.toLowerCase()
  const mapped = catalogGenres.filter(genre => new RegExp("\\b" + genre.toLowerCase().replace(/-/g, "[- ]") + "\\b").test(text)) as string[]
  if (/science fiction|sci[ -]fi/.test(text)) mapped.push("Sci-Fi")
  if (/animated|animation/.test(text)) mapped.push("Animation")
  if (/historical|biograph/.test(text)) mapped.push("History")
  if (/romantic/.test(text)) mapped.push("Romance")
  if (/musical/.test(text)) mapped.push("Music")
  return [...new Set(mapped)]
}
async function wikiPage(state: State, year: number, cursor: string | null) {
  const url = new URL("https://en.wikipedia.org/w/api.php")
  url.search = new URLSearchParams({ action: "query", generator: "categorymembers", gcmtitle: "Category:" + year + "_films",
    gcmtype: "page", gcmnamespace: "0", gcmsort: "timestamp", gcmdir: "desc", gcmlimit: "50", prop: "pageprops", ppprop: "wikibase_item", format: "json", formatversion: "2", ...(cursor ? { gcmcontinue: cursor } : {}) }).toString()
  const result = await json<{ error?: unknown; query?: { pages?: { title: string; pageprops?: { wikibase_item?: string } }[] }; continue?: { gcmcontinue?: string } }>(url)
  if (!result || result.error) throw new Error("Wikipedia category lookup failed")
  const pages = result.query?.pages ?? []
  const ids = [...new Set(pages.flatMap(p => p.pageprops?.wikibase_item && /^Q\d+$/.test(p.pageprops.wikibase_item) ? [p.pageprops.wikibase_item] : []))]
  const entities = await wikiEntities(ids, "labels|descriptions|claims")
  const genreIds = [...new Set(Object.values(entities).flatMap(e => values(e, "P136").flatMap(v => claimId(v) ?? [])))]
  const genreEntities = await wikiEntities(genreIds, "labels")
  for (const page of pages) {
    const qid = page.pageprops?.wikibase_item
    const entity = qid && entities[qid]
    if (!qid || !entity) continue
    const dates = values(entity, "P577").flatMap(v => claimDate(v) ?? []).sort()
    const description = entity.descriptions?.en?.value ?? null
    const genreLabels = values(entity, "P136").flatMap(v => { const id = claimId(v); return id ? genreEntities[id]?.labels?.en?.value ?? [] : [] })
    // The film category is the discovery source; require corroborating movie metadata to reject lists and unrelated pages.
    if (!values(entity, "P577").length && !/\bfilm\b/i.test(description ?? "")) continue
    if (genreLabels.some(label => /pornograph|adult film/i.test(label)) || /pornograph|adult film/i.test(description ?? "")) continue
    const id = 1_000_000_000 + Number(qid.slice(1))
    if (!Number.isSafeInteger(id) || id > 2_147_483_647) continue
    const date = dates[0]
    const title = (entity.labels?.en?.value || page.title).replace(/\s+\(\d{4} film\)$/, "").trim()
    if (!title) continue
    upsert(state, "wikimedia", { type: "movie", tmdbId: id, title, year: dateYear(date) ?? year, releaseDate: date,
      rating: null, ratingSource: "Wikidata", posterPath: null, backdropPath: null, overview: description,
      genreIds: [], genres: [...new Set(genreLabels.flatMap(wikiGenres))] })
    state.sources.wikimedia.checked++
  }
  return result.continue?.gcmcontinue ?? null
}
async function syncMovies(state: State) {
  const current = new Date().getUTCFullYear()
  if (state.wikiYear < current - 1 || state.wikiYear > current + 1) { state.wikiYear = current; state.wikiCursor = null }
  const year = state.wikiYear
  // Revisit recent category additions every run, even during a deep backfill.
  if (year !== current || state.wikiCursor) { await wikiPage(state, current, null); save(state) }
  state.wikiCursor = await wikiPage(state, year, state.wikiCursor)
  if (!state.wikiCursor) state.wikiYear = year === current ? current - 1 : year === current - 1 ? current + 1 : current
}

async function runSource(state: State, key: Source, task: (s: State) => Promise<void>, cadence: number, force: boolean) {
  const info = state.sources[key]
  if (!sourceCanRefresh(info, cadence, force)) return
  info.attempted = new Date().toISOString()
  info.retryAt = null
  save(state)
  try { await task(state); info.succeeded = new Date().toISOString(); info.error = null }
  catch (error) {
    info.error = error instanceof Error ? error.message.replace(/https?:\/\/\S+/g, "[upstream URL]").slice(0, 250) : "Source request failed"
    info.retryAt = error instanceof UpstreamError ? error.retryAt : null
  }
  save(state)
}
export async function refreshCatalog(force = true) {
  if (disabled() || runtime.running) return false
  runtime.running = true
  runtime.next = null
  try {
    // Work on a private copy; readers only see complete, atomically saved progress.
    const state = structuredClone(readState())
    // Independent network sources run sequentially to serialize persistence.
    await runSource(state, "wikimedia", syncMovies, interval, force)
    await runSource(state, "tvmaze", syncTV, state.tvQueue.length ? drainInterval : interval, force)
    return true
  } finally {
    runtime.running = false
    runtime.next = new Date(Date.now() + (readState().tvQueue.length ? drainInterval : interval)).toISOString()
  }
}
export function startCatalogScheduler() {
  if (disabled() || runtime.scheduled) return
  runtime.scheduled = true
  runtime.next = new Date().toISOString()
  const tick = () => {
    if (!runtime.running && (!runtime.next || Date.parse(runtime.next) <= Date.now())) void refreshCatalog(false).catch(error => console.error("Catalog update failed:", error instanceof Error ? error.message : "Unknown failure"))
  }
  const first = setTimeout(tick, 1000)
  first.unref()
  const timer = setInterval(tick, 15_000)
  timer.unref()
}
