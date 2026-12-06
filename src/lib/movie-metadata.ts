import { z } from "zod"
import { DatabaseSync } from "node:sqlite"
import { resolve } from "node:path"
import { readBody } from "./http"
import { takeAttempt } from "./credentials"
import { posterUrl, type MovieMetadata, type Title } from "./titles"

const empty: MovieMetadata = { overview: null, posterPath: null, source: null, sourceUrl: null }
const nameKey = (name: string) => name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
const articleName = (name: string) => name.replace(/\s*\((?:\d{4}\s+)?(?:[\w-]+\s+)*(?:film|TV series|television series|miniseries)\)$/i, "")
const moveArticle = (name: string) => name.trim().replace(/^(.*),\s*(the|a|an|le|la|les|el|il|lo|i|un|une)$/i, "$2 $1")

export function titleAliases(name: string) {
  // MovieLens includes alternate-language and release titles in parentheses.
  const base = articleName(name)
  const parts = [base, base.replace(/\s*\([^()]*\)/g, ""), ...Array.from(base.matchAll(/\(([^()]+)\)/g), match => match[1].replace(/^a\.k\.a\.\s*/i, ""))]
  const episode = base.match(/^Star Wars:\s*Episode\s+[IVX]+\s*[-–—:]\s*(.+)$/i)
  if (episode) {
    parts.push(episode[1])
    if (/^Episode IV\b/i.test(base.slice("Star Wars: ".length))) parts.push("Star Wars")
  }
  return [...new Set(parts.map(moveArticle).filter(part => part.length > 0 && !/^\d{4}$/.test(part)))].slice(0, 6)
}

const providerCooldown = new Map<string, number>()

async function publicJson(url: URL) {
  if ((providerCooldown.get(url.origin) ?? 0) > Date.now()) throw new MetadataBusy("Metadata provider is cooling down")
  const response = await fetch(url, { signal: AbortSignal.timeout(7000), redirect: "error", cache: "no-store", headers: { Accept: "application/json", "User-Agent": "MovieRoll/1.0 (independent film and television discovery catalog)" } })
  if (response.status === 429 || response.status === 503) {
    // Honor Retry-After before sending another search to this provider.
    const header = response.headers.get("retry-after")
    const seconds = header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header ?? "") - Date.now()
    providerCooldown.set(url.origin, Date.now() + Math.max(60_000, Number.isFinite(seconds) ? seconds : 0))
  }
  if (!response.ok) throw new Error("Metadata source HTTP " + response.status)
  const body = await readBody(response, 2_000_000)
  if (!body) throw new Error("Invalid metadata response")
  return JSON.parse(body) as unknown
}

const wikiPage = z.object({ title: z.string().max(500), description: z.string().optional(), extract: z.string().optional(), missing: z.boolean().optional(), thumbnail: z.object({ source: z.string().max(2000), width: z.number(), height: z.number() }).optional() })

export function wikipediaMetadata(payload: unknown, title: Title): MovieMetadata {
  const parsed = z.object({ query: z.object({ pages: z.array(z.unknown()).max(30), redirects: z.array(z.object({ from: z.string(), to: z.string() })).optional() }) }).safeParse(payload)
  if (!parsed.success || !title.year) return empty
  const aliases = new Set(titleAliases(title.title).map(nameKey))
  const redirects = new Set((parsed.data.query.redirects ?? []).filter(row => aliases.has(nameKey(articleName(row.from)))).map(row => nameKey(row.to)))
  // Match the film title and release year, never a similarly named book, series or remake.
  const matches = parsed.data.query.pages.flatMap(raw => {
    const page = wikiPage.safeParse(raw)
    if (!page.success || page.data.missing || (!aliases.has(nameKey(articleName(page.data.title))) && !redirects.has(nameKey(page.data.title)))) return []
    const description = page.data.description ?? ""
    const format = title.type === "movie" ? "film" : "(?:television series|TV series|miniseries|television show|TV show)"
    const release = new RegExp(`\\b${title.year}\\b[^.]{0,100}\\b${format}\\b`, "i")
    const introduction = page.data.extract?.slice(0, 400) ?? ""
    if ((!release.test(description) && !release.test(introduction)) || /\b(?:soundtrack|list of|episode of|novel|video game)\b/i.test(description) || (title.type === "movie" && /\b(?:television series|TV series)\b/i.test(description))) return []
    return [page.data]
  })
  // Prefer an article with both useful fields when aliases point to multiple pages.
  if (!matches.length) return empty
  const page = matches.find(item => item.extract && item.thumbnail) ?? matches[0]
  // Portrait artwork is useful in a movie card; don't show a random landscape still.
  const image = page.thumbnail && page.thumbnail.height > page.thumbnail.width ? posterUrl(page.thumbnail.source) : null
  return { overview: page.extract?.trim().slice(0, 1800) || null, posterPath: image, source: "Wikipedia", sourceUrl: "https://en.wikipedia.org/wiki/" + encodeURIComponent(page.title.replaceAll(" ", "_")) }
}

const appleMovie = z.object({ kind: z.literal("feature-movie"), trackName: z.string(), releaseDate: z.string(), trackViewUrl: z.string(), artworkUrl100: z.string().optional(), longDescription: z.string().optional(), shortDescription: z.string().optional() })

export function appleMetadata(payload: unknown, title: Title): MovieMetadata {
  const parsed = z.object({ results: z.array(z.unknown()).max(200) }).safeParse(payload)
  if (!parsed.success || !title.year) return empty
  for (const raw of parsed.data.results) {
    const row = appleMovie.safeParse(raw)
    if (!row.success || !titleAliases(title.title).some(alias => nameKey(alias) === nameKey(row.data.trackName)) || Number(row.data.releaseDate.slice(0, 4)) !== title.year) continue
    const item = row.data
    let url: URL
    try { url = new URL(item.trackViewUrl) } catch { continue }
    if (url.origin !== "https://itunes.apple.com" || url.username || url.password || !url.pathname.startsWith("/us/movie/")) continue
    const posterPath = posterUrl(item.artworkUrl100?.replace(/\/100x100bb\.(jpg|png)$/i, "/300x300bb.$1"))
    return { posterPath, overview: (item.longDescription || item.shortDescription || "").trim().slice(0, 1800) || null, source: "Apple TV Store", sourceUrl: url.href }
  }
  return empty
}

const cache = new Map<string, { expires: number; value: Promise<MovieMetadata> }>()
let disk: DatabaseSync | undefined
function metadataDisk() {
  if (!disk) {
    // Isolated QA uses a temporary catalog path; don't touch the user's cache in tests.
    disk = new DatabaseSync(process.env.CATALOG_SYNC_FILE ? process.env.CATALOG_SYNC_FILE + ".metadata.db" : resolve("db/discovery/metadata-cache.db"))
    disk.exec("CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, payload TEXT NOT NULL)")
  }
  return disk
}

function readCached(key: string, allowExpired = false) {
  try {
    const row = metadataDisk().prepare("SELECT payload FROM metadata WHERE key = ? AND (? = 1 OR expires > ?)").get(key, Number(allowExpired), Date.now())
    if (typeof row?.payload === "string") return JSON.parse(row.payload) as MovieMetadata
  } catch { /* Metadata is still available when the optional disk cache cannot open. */ }
  return null
}

function writeCached(key: string, value: MovieMetadata, expires: number) {
  try {
    const db = metadataDisk()
    db.prepare("INSERT OR REPLACE INTO metadata VALUES (?, ?, ?)").run(key, expires, JSON.stringify(value))
    // Keep successful metadata for the persistent artwork backfill.
  } catch { /* The in-memory cache remains usable. */ }
}

export class MetadataBusy extends Error {}

function combine(primary: MovieMetadata, other: MovieMetadata): MovieMetadata {
  const overview = primary.overview ? primary : other
  const poster = primary.posterPath ? primary : other
  const distinct = primary.posterPath && other.posterPath && primary.posterPath !== other.posterPath
  return { overview: overview.overview, posterPath: poster.posterPath, source: overview.source ?? poster.source, sourceUrl: overview.sourceUrl ?? poster.sourceUrl,
    artworkSource: poster.artworkSource ?? poster.source ?? undefined, artworkSourceUrl: poster.artworkSourceUrl ?? poster.sourceUrl ?? undefined,
    alternatePoster: distinct ? other.posterPath : poster.alternatePoster ?? null,
    alternateArtworkSource: distinct ? other.artworkSource ?? other.source ?? undefined : poster.alternateArtworkSource,
    alternateArtworkSourceUrl: distinct ? other.artworkSourceUrl ?? other.sourceUrl ?? undefined : poster.alternateArtworkSourceUrl }
}

async function lookupWiki(title: Title, search = false) {
  if (!takeAttempt("metadata:wiki", 100, 60_000)) throw new MetadataBusy("Metadata lookup is busy")
  const url = new URL("https://en.wikipedia.org/w/api.php")
  const aliases = titleAliases(title.title).map(name => name.replaceAll("|", " ").slice(0, 250))
  const suffix = title.type === "movie" ? "film" : "TV series"
  const query: Record<string, string> = search ? { generator: "search", gsrsearch: `"${(aliases[1] ?? aliases[0]).replaceAll('"', ' ')}" ${title.year} ${suffix}`, gsrnamespace: "0", gsrlimit: "10" } :
    { titles: [...new Set(aliases.flatMap(name => [name, `${name} (${suffix})`, `${name} (${title.year} ${suffix})`]))].slice(0, 18).join("|"), redirects: "1" }
  url.search = new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...query, prop: "extracts|pageimages|description", exintro: "1", explaintext: "1", exsentences: "5", exlimit: "max", piprop: "thumbnail", pithumbsize: "350", pilicense: "any", pilimit: "20" }).toString()
  return wikipediaMetadata(await publicJson(url), title)
}

async function lookupTVmaze(title: Title): Promise<MovieMetadata> {
  if (title.tmdbId < 1_000_000_000) return empty
  if (!takeAttempt("metadata:tvmaze", 100, 60_000)) throw new MetadataBusy("TV metadata lookup is busy")
  const id = title.tmdbId - 1_000_000_000
  const data = await publicJson(new URL("https://api.tvmaze.com/shows/" + id))
  const row = z.object({ id: z.literal(id), summary: z.string().nullish(), image: z.object({ medium: z.string(), original: z.string() }).nullish() }).safeParse(data)
  if (!row.success) return empty
  const text = row.data.summary?.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 1800) || null
  return { overview: text, posterPath: posterUrl(row.data.image?.medium), source: "TVmaze", sourceUrl: "https://www.tvmaze.com/shows/" + id }
}

export function getMovieMetadata(title: Title): Promise<MovieMetadata> {
  const key = "v3:" + title.type + ":" + title.tmdbId + ":" + title.year + ":" + nameKey(title.title)
  const cached = cache.get(key)
  if (cached && cached.expires > Date.now()) return cached.value
  const stored = readCached(key)
  if (stored) return Promise.resolve(stored)
  const stale = readCached(key, true)
  // Share concurrent worker lookups and retain old data if a provider is unavailable.
  if (cache.size >= 3000) cache.delete(cache.keys().next().value!)
  const value = (async () => {
    let result = empty
    let temporaryFailure = false
    async function add(lookup: () => Promise<MovieMetadata>) {
      try { result = combine(result, await lookup()) }
      catch (error) {
        temporaryFailure = true
        // A temporary provider outage should not be cached as a missing movie.
        if (!(error instanceof MetadataBusy)) console.warn("Title metadata provider:", error instanceof Error ? error.message : "request failed")
      }
    }
    if (title.type === "tv") await add(() => lookupTVmaze(title))
    if (title.year && (!result.posterPath || !result.overview)) await add(() => lookupWiki(title))
    if (title.year && (!result.posterPath || !result.overview)) await add(() => lookupWiki(title, true))
    if (title.type === "movie" && title.year && (!result.posterPath || !result.overview)) await add(() => lookupApple(title))
    if (!result.posterPath && !result.overview && temporaryFailure && !stale) throw new MetadataBusy("Metadata sources are temporarily busy")
    return stale ? combine(result, stale) : result
  })()
  const entry = { expires: Date.now() + 60_000, value }
  cache.set(key, entry)
  void value.then(result => {
    const full = !!result.posterPath && !!result.overview
    entry.expires = Date.now() + (full ? 14 * 24 * 60 * 60_000 : 30_000)
    if (full || result.posterPath || result.overview) writeCached(key, result, entry.expires)
  }, () => { if (cache.get(key) === entry) cache.delete(key) })
  return value
}

async function lookupApple(title: Title) {
  // Share Apple's documented search quota with the streaming availability endpoint.
  if (!takeAttempt("watch:apple", 18, 60_000)) throw new MetadataBusy("Apple metadata lookup is busy")
  const url = new URL("https://itunes.apple.com/search")
  const aliases = titleAliases(title.title)
  url.search = new URLSearchParams({ term: (aliases[1] ?? aliases[0]).slice(0, 250), country: "US", media: "all", limit: "50" }).toString()
  return appleMetadata(await publicJson(url), title)
}
