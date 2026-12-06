import { isIP } from "node:net"
import { z } from "zod"
import { readBody } from "./http"
import { takeAttempt } from "./credentials"
import type { Title, WatchProvider } from "./titles"

// Store offers and network metadata are fetched only on demand, from fixed public hosts.
async function publicJson(url: URL, headers: Record<string, string> = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000), redirect: "error", cache: "no-store", headers })
  if (!response.ok) throw new Error("Provider returned HTTP " + response.status)
  const body = await readBody(response, 2_000_000)
  if (body === null) throw new Error("Invalid provider response")
  return JSON.parse(body) as unknown
}

const appleRecord = z.object({
  kind: z.literal("feature-movie"), trackName: z.string().max(500), releaseDate: z.string(),
  trackViewUrl: z.string().max(1000), currency: z.string().regex(/^[A-Z]{3}$/),
  trackPrice: z.number().optional(), trackRentalPrice: z.number().optional(),
})
const nameKey = (name: string) => name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ")

export function appleOffers(payload: unknown, title: Title, region: string) {
  const rent: WatchProvider[] = [], buy: WatchProvider[] = []
  const parsed = z.object({ results: z.array(z.unknown()).max(200) }).safeParse(payload)
  if (!parsed.success) throw new Error("Invalid Apple search response")
  if (title.type !== "movie" || !title.year) return { rent, buy }
  // An exact title and release year prevent a similarly named remake becoming a false offer.
  for (const raw of parsed.data.results) {
    const record = appleRecord.safeParse(raw)
    if (!record.success) continue
    const item = record.data
    if (nameKey(item.trackName) !== nameKey(title.title) || Number(item.releaseDate.slice(0, 4)) !== title.year) continue
    let url: URL
    try { url = new URL(item.trackViewUrl) } catch { continue }
    if (url.origin !== "https://itunes.apple.com" || url.username || url.password || !url.pathname.startsWith("/" + region.toLowerCase() + "/movie/")) continue
    const offer = { name: "Apple TV Store", logoPath: null, url: url.href, currency: item.currency }
    if (item.trackRentalPrice !== undefined && item.trackRentalPrice >= 0) rent.push({ ...offer, price: item.trackRentalPrice })
    if (item.trackPrice !== undefined && item.trackPrice >= 0) buy.push({ ...offer, price: item.trackPrice })
  }
  return { rent: rent.slice(0, 3), buy: buy.slice(0, 3) }
}

export async function appleAvailability(title: Title, region: string) {
  // Apple documents a limit of approximately 20 searches per minute.
  if (!takeAttempt("watch:apple", 18, 60_000)) throw new Error("Apple search rate limit")
  const url = new URL("https://itunes.apple.com/search")
  // The broad search still returns film records on storefronts where the movie-only search is empty.
  url.search = new URLSearchParams({ term: title.title.slice(0, 250), country: region, media: "all", limit: "50" }).toString()
  return appleOffers(await publicJson(url), title, region)
}

export async function tvmazeChannel(id: number) {
  const data = await publicJson(new URL("https://api.tvmaze.com/shows/" + id))
  const channel = z.object({ name: z.string().min(1).max(200) }).nullish()
  const result = z.object({ id: z.literal(id), network: channel, webChannel: channel }).safeParse(data)
  return result.success ? result.data.webChannel?.name ?? result.data.network?.name : undefined
}

type Offers = Record<"streaming" | "rent" | "buy" | "free" | "ads", WatchProvider[]>
const emptyOffers = (): Offers => ({ streaming: [], rent: [], buy: [], free: [], ads: [] })

// Provider links are displayed as external links; the server never follows them.
function safeProviderLink(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (url.protocol !== "https:" || url.username || url.password || url.port || !host.includes(".") || isIP(host) || /\.(localhost|local|internal|test|invalid)$/.test(host)) return undefined
    return url.href
  } catch { return undefined }
}

const watchmodeHit = z.object({ id: z.number().int().positive(), name: z.string(), year: z.number().nullish(), type: z.string() })
const watchmodeRow = z.object({ name: z.string().min(1).max(200), type: z.enum(["sub", "rent", "buy", "free", "tve"]), region: z.string(), web_url: z.string().max(4000).nullish(), price: z.number().nonnegative().nullish() })

export function watchmodeMatch(payload: unknown, title: Title) {
  const response = z.object({ title_results: z.array(z.unknown()).max(1000) }).safeParse(payload)
  if (!response.success) throw new Error("Invalid Watchmode search response")
  const hits = response.data.title_results.flatMap(raw => {
    const hit = watchmodeHit.safeParse(raw)
    return hit.success && hit.data.year === title.year && nameKey(hit.data.name) === nameKey(title.title) &&
      (title.type === "movie" ? hit.data.type === "movie" : ["tv_series", "tv_miniseries"].includes(hit.data.type)) ? [hit.data] : []
  })
  return hits.length === 1 ? hits[0].id : null
}

export function watchmodeOffers(payload: unknown, region: string): Offers {
  const result = emptyOffers()
  const records = z.array(z.unknown()).max(2000).parse(payload)
  for (const raw of records) {
    const parsed = watchmodeRow.safeParse(raw)
    if (!parsed.success || parsed.data.region.toUpperCase() !== region) continue
    const row = parsed.data
    // TV provider access requires a separate subscription; keep it labelled.
    const group = row.type === "sub" || row.type === "tve" ? "streaming" : row.type
    result[group].push({ name: row.name + (row.type === "tve" ? " (TV provider)" : ""), logoPath: null, url: safeProviderLink(row.web_url) })
  }
  return result
}

export async function watchmodeAvailability(title: Title, region: string) {
  const key = process.env.WATCHMODE_API_KEY?.trim()
  if (!key || !title.year) return null
  if (!takeAttempt("watch:watchmode", 10, 60_000)) throw new Error("Watchmode rate limit")
  const search = new URL("https://api.watchmode.com/v1/search/")
  search.search = new URLSearchParams({ search_field: "name", search_value: title.title.slice(0, 250) }).toString()
  const id = watchmodeMatch(await publicJson(search, { "X-API-Key": key }), title)
  if (!id) return emptyOffers()
  const sources = new URL("https://api.watchmode.com/v1/title/" + id + "/sources/")
  sources.search = new URLSearchParams({ regions: region }).toString()
  return watchmodeOffers(await publicJson(sources, { "X-API-Key": key }), region)
}

const streamingShow = z.object({
  title: z.string(), showType: z.enum(["movie", "series"]), releaseYear: z.number().nullish(),
  firstAirYear: z.number().nullish(), streamingOptions: z.record(z.string(), z.array(z.unknown()).max(2000)),
})
const streamingRow = z.object({
  service: z.object({ name: z.string().min(1).max(200) }), type: z.enum(["subscription", "free", "rent", "buy", "addon"]),
  link: z.string().max(4000).nullish(), addon: z.object({ name: z.string().max(200) }).nullish(),
  price: z.object({ amount: z.union([z.string(), z.number()]), currency: z.string().regex(/^[A-Z]{3}$/) }).nullish(),
})

export function streamingOffers(payload: unknown, title: Title, region: string): Offers {
  const result = emptyOffers()
  const records = z.array(z.unknown()).max(1000).parse(payload)
  const hits = records.flatMap(raw => {
    const show = streamingShow.safeParse(raw)
    return show.success && nameKey(show.data.title) === nameKey(title.title) &&
      show.data.showType === (title.type === "movie" ? "movie" : "series") &&
      (title.type === "movie" ? show.data.releaseYear : show.data.firstAirYear) === title.year ? [show.data] : []
  })
  if (hits.length !== 1) return result
  for (const raw of hits[0].streamingOptions[region.toLowerCase()] ?? []) {
    const parsed = streamingRow.safeParse(raw)
    if (!parsed.success) continue
    const row = parsed.data
    const group = row.type === "subscription" || row.type === "addon" ? "streaming" : row.type
    const amount = row.price ? Number(row.price.amount) : NaN
    result[group].push({
      name: row.service.name + (row.type === "addon" ? " (" + (row.addon?.name || "add-on") + ")" : ""),
      logoPath: null, url: safeProviderLink(row.link),
      ...(Number.isFinite(amount) && amount >= 0 && row.price ? { price: amount, currency: row.price.currency } : {}),
    })
  }
  return result
}

export async function streamingAvailability(title: Title, region: string) {
  const direct = process.env.STREAMING_AVAILABILITY_API_KEY?.trim()
  const rapid = process.env.STREAMING_AVAILABILITY_RAPIDAPI_KEY?.trim()
  if ((!direct && !rapid) || !title.year) return null
  if (!takeAttempt("watch:streaming", 10, 60_000)) throw new Error("Streaming availability rate limit")
  const url = new URL(direct ? "https://api.movieofthenight.com/v4/shows/search/title" : "https://streaming-availability.p.rapidapi.com/shows/search/title")
  url.search = new URLSearchParams({ country: region.toLowerCase(), title: title.title.slice(0, 250), show_type: title.type === "movie" ? "movie" : "series" }).toString()
  const headers: Record<string, string> = direct ? { "X-API-Key": direct } : { "X-RapidAPI-Key": rapid!, "X-RapidAPI-Host": url.hostname }
  return streamingOffers(await publicJson(url, headers), title, region)
}
