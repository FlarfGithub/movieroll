export type TitleType = "movie" | "tv"

export interface Title {
  type: TitleType
  tmdbId: number
  imdbId?: string
  title: string
  overview: string | null
  posterPath: string | null
  backdropPath: string | null
  year: number | null
  releaseDate?: string
  rating: number | null
  ratingSource?: string
  voteCount?: number
  genreIds: number[]
  genres?: string[]
}

export interface MovieMetadata {
  overview: string | null
  posterPath: string | null
  source: "Wikipedia" | "Apple TV Store" | "TVmaze" | null
  sourceUrl: string | null
  artworkSource?: string
  artworkSourceUrl?: string
  alternatePoster?: string | null
  alternateArtworkSource?: string
  alternateArtworkSourceUrl?: string
  remoteArtwork?: string | null
}

export interface WatchProvider {
  name: string
  logoPath: string | null
  url?: string
  price?: number
  currency?: string
}

export interface Availability {
  region: string
  link: string
  streaming: WatchProvider[]
  rent: WatchProvider[]
  buy: WatchProvider[]
  free?: WatchProvider[]
  ads?: WatchProvider[]
  searchUrl?: string
  sources?: string[]
  sourceStatus?: { name: string; state: "checked" | "unavailable" | "not configured" | "not applicable" }[]
  originalChannel?: string
  checkedAt?: string
}

export const catalogGenres = [
  "Action", "Adventure", "Animation", "Anime", "Comedy", "Crime", "Documentary", "Drama",
  "Family", "Fantasy", "Film-Noir", "Game-Show", "History", "Horror", "Music", "Mystery", "Reality-TV", "Romance", "Sci-Fi",
  "Sport", "Talk-Show", "Thriller", "War", "Western", "Espionage", "Food", "Legal", "Medical", "Nature", "Supernatural", "Travel", "DIY",
] as const

export const genres = {
  movie: [
    [28, "Action"], [12, "Adventure"], [16, "Animation"], [35, "Comedy"], [80, "Crime"],
    [99, "Documentary"], [18, "Drama"], [10751, "Family"], [14, "Fantasy"], [36, "History"],
    [27, "Horror"], [10402, "Music"], [9648, "Mystery"], [10749, "Romance"],
    [878, "Science Fiction"], [53, "Thriller"], [10752, "War"], [37, "Western"],
  ],
  tv: [
    [10759, "Action & Adventure"], [16, "Animation"], [35, "Comedy"], [80, "Crime"],
    [99, "Documentary"], [18, "Drama"], [10751, "Family"], [9648, "Mystery"],
    [10764, "Reality"], [10765, "Sci-Fi & Fantasy"], [10768, "War & Politics"], [37, "Western"], [10762, "Kids"], [10767, "Talk"], [10763, "News"], [10766, "Soap"],
  ],
} satisfies Record<TitleType, [number, string][]>

export function genreNames(type: TitleType, ids: number[]) {
  return ids.flatMap((id) => {
    const genre = genres[type].find(([genreId]) => id === genreId)
    return genre ? [genre[1]] : []
  })
}

export function titleGenres(title: Pick<Title, "type" | "genreIds" | "genres">) {
  return title.genres ?? genreNames(title.type, title.genreIds)
}

export function posterUrl(path: string | null | undefined, width: "w92" | "w342" | "w500" | "w1280" = "w342") {
  void width
  if (!path) return null
  if (/^\/api\/artwork\/[a-f0-9]{64}$/.test(path)) return path
  if (/^https:\/\/static\.tvmaze\.com\/uploads\/images\/[a-z_]+\/\d+\/\d+\.(jpg|jpeg|png|webp)$/i.test(path)) return path
  try {
    const url = new URL(path)
    if (url.protocol !== "https:" || url.port || url.username || url.password) return null
    if (["upload.wikimedia.org", "thumb.wikimedia.org"].includes(url.hostname) && url.pathname.startsWith("/wikipedia/") && /\.(jpe?g|png|webp)$/i.test(url.pathname)) return url.href
    if (/^is\d+-ssl\.mzstatic\.com$/.test(url.hostname) && url.pathname.startsWith("/image/thumb/") && /\.(jpe?g|png|webp)$/i.test(url.pathname)) return url.href
  } catch { /* Invalid artwork URL. */ }
  return null
}

export function titleUrl(title: Pick<Title, "type" | "tmdbId" | "title">) {
  if (title.type === "tv" && title.tmdbId >= 1_000_000_000) return "https://www.tvmaze.com/shows/" + (title.tmdbId - 1_000_000_000)
  if (title.type === "movie" && title.tmdbId >= 1_000_000_000) return "https://www.wikidata.org/wiki/Q" + (title.tmdbId - 1_000_000_000)
  return "https://en.wikipedia.org/wiki/Special:Search?" + new URLSearchParams({ search: title.title + (title.type === "movie" ? " film" : " television series") })
}

export function titlePath(title: Pick<Title, "type" | "tmdbId" | "imdbId">) {
  const params = new URLSearchParams({ title: title.type + "-" + title.tmdbId })
  return "/?" + params
}

