"use client"

import Link from "next/link"
import { useEffect, useState, type Ref } from "react"
import { useSession } from "next-auth/react"
import { ArrowUpRight, Bookmark, Check, LoaderCircle, Search, Shuffle, Star } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TitlePoster } from "@/components/title-poster"
import { useMovieMetadata } from "@/hooks/use-movie-metadata"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { type Availability, type Title, titleGenres, titlePath, titleUrl, type WatchProvider } from "@/lib/titles"

export function TitleDetails({ title, onRoll, titleRef }: {
  title: Title; onRoll: () => void; titleRef: Ref<HTMLHeadingElement>
}) {
  const { data: session, status } = useSession()
  const user = session?.user
  const [savedId, setSavedId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [lookupComplete, setLookupComplete] = useState(false)
  const key = new URLSearchParams({ type: title.type, tmdbId: String(title.tmdbId) })
  const query = key.toString()
  // The dialog also reads local source and attribution details for complete titles.
  const metadata = useMovieMetadata(title.type, title.tmdbId, true, true, title.title, title.year)

  useEffect(() => {
    if (!user?.id) return
    const controller = new AbortController()
    fetchJson<{ id: string } | null>("/api/watchlist?" + query, { signal: controller.signal })
      .then((item) => { if (!controller.signal.aborted) setSavedId(item?.id ?? null) })
      .catch(() => {})
      .finally(() => { if (!controller.signal.aborted) setLookupComplete(true) })
    return () => controller.abort()
  }, [query, user?.id])

  async function toggleSave() {
    setSaving(true)
    try {
      if (savedId) {
        await fetchJson("/api/watchlist/" + encodeURIComponent(savedId), { method: "DELETE" })
        setSavedId(null)
        toast.success("Removed from your watchlist.")
      } else {
        const { id } = await fetchJson<{ id: string }>("/api/watchlist", jsonPost({ type: title.type, tmdbId: title.tmdbId, imdbId: title.imdbId }))
        setSavedId(id)
        toast.success("Saved to your watchlist.")
      }
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const returnTo = titlePath(title)
  const tags = titleGenres(title)
  return (
    <>
      <div className="title-summary">
        <TitlePoster path={title.posterPath ?? metadata.data?.posterPath} type={title.type} title={title.title} year={title.year} titleId={title.tmdbId} className="dialog-poster" eager />
        <div>
          <div className="title-meta">
            <Badge variant="secondary">{title.type === "movie" ? "Movie" : "TV series"}</Badge>
            {title.year && <span>{title.year}</span>}
            {title.rating !== null && <span className="rating"><Star size={15} /> {title.rating.toFixed(1)} / 10</span>}
          </div>
          <p className="text-xs text-muted-foreground">{title.rating === null ? "Not rated yet" : (title.ratingSource ?? "Catalog rating") + (title.voteCount ? " · " + title.voteCount.toLocaleString() + " votes" : "")}</p>
          <DialogTitle className="dialog-title" ref={titleRef} tabIndex={-1}>{title.title}</DialogTitle>
          {!!tags.length && <p className="title-genres">{tags.join(" · ")}</p>}
          <DialogDescription className="title-description">{metadata.data?.overview || title.overview || (metadata.loading ? "Loading synopsis…" : "A synopsis is unavailable for this title.")}</DialogDescription>
          {!metadata.loading && (!metadata.data?.overview && !title.overview || !metadata.data?.posterPath && !title.posterPath) && <Button size="sm" variant="ghost" onClick={metadata.retry}>Check local library again</Button>}
          {metadata.data?.sourceUrl && <a className="text-link" href={metadata.data.sourceUrl} target="_blank" rel="noreferrer">Title information: {metadata.data.source} <ArrowUpRight size={14} /></a>}
          {metadata.data?.artworkSourceUrl && metadata.data.artworkSourceUrl !== metadata.data.sourceUrl && <a className="text-link" href={metadata.data.artworkSourceUrl} target="_blank" rel="noreferrer">Artwork: {metadata.data.artworkSource} <ArrowUpRight size={14} /></a>}
          {metadata.data?.source === "Wikipedia" && <p className="text-xs text-muted-foreground">Wikipedia text: <a className="text-link" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Artwork rights belong to their respective owners.</p>}
          <a className="text-link" href={titleUrl(title)} target="_blank" rel="noreferrer">View on {title.tmdbId >= 1_000_000_000 ? title.type === "tv" ? "TVmaze" : "Wikidata" : "Wikipedia"} <ArrowUpRight size={14} /></a>
        </div>
      </div>
      <div className="title-actions">
        {user ? (
          <Button onClick={() => void toggleSave()} disabled={saving || !lookupComplete} aria-pressed={!!savedId}>
            {saving ? <LoaderCircle className="animate-spin" /> : savedId ? <Check /> : <Bookmark />}
            {savedId ? "Saved to watchlist" : "Save to watchlist"}
          </Button>
        ) : status === "loading" ? (
          <Button disabled><LoaderCircle className="animate-spin" /> Checking account</Button>
        ) : (
          <Button asChild><Link href={"/auth/signin?callbackUrl=" + encodeURIComponent(returnTo)}><Bookmark /> Sign in to save</Link></Button>
        )}
        <Button variant="outline" onClick={onRoll}><Shuffle /> Spin again</Button>
      </div>
      <Button asChild variant="outline"><Link href={"/reviews?" + query}>Community reviews and discussion</Link></Button>
      <Streaming key={title.type + title.tmdbId} title={title} />
    </>
  )
}

const regions = [["US", "United States"], ["RO", "Romania"], ["GB", "United Kingdom"], ["CA", "Canada"], ["AU", "Australia"], ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"], ["IT", "Italy"], ["IN", "India"], ["BR", "Brazil"], ["JP", "Japan"]]

function Streaming({ title }: { title: Title }) {
  const [region, setRegion] = useState(() => {
    if (typeof navigator === "undefined") return "US"
    const country = navigator.language.split("-").at(-1)?.toUpperCase()
    return regions.some(([code]) => code === country) ? country! : navigator.language === "ro" ? "RO" : "US"
  })
  const [availability, setAvailability] = useState<Availability | null | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const countryName = regions.find(([code]) => code === region)?.[1] ?? region
  const googleSearch = new URLSearchParams({
    q: `where to watch ${title.title}${title.year ? ` (${title.year})` : ""} ${title.type === "movie" ? "movie" : "TV series"} in ${countryName}`,
    gl: region.toLowerCase(),
  })

  async function check() {
    setLoading(true)
    setError("")
    setAvailability(undefined)
    try {
      const search = new URLSearchParams({ type: title.type, tmdbId: String(title.tmdbId), region })
      setAvailability(await fetchJson("/api/titles/availability?" + search))
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="streaming">
      <h3>Where to watch</h3>
      <Button asChild className="w-fit max-w-full">
        <a href={"https://www.google.com/search?" + googleSearch} target="_blank" rel="noopener noreferrer">
          <Search size={16} aria-hidden="true" /> Search on Google <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </Button>
      <div className="streaming-controls">
        <Select value={region} disabled={loading} onValueChange={(value) => { setRegion(value); setAvailability(undefined); setError("") }}>
          <SelectTrigger aria-label="Streaming region"><SelectValue /></SelectTrigger>
          <SelectContent>
            {regions.map(([code, name]) => <SelectItem key={code} value={code}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="secondary" onClick={() => void check()} disabled={loading}>{loading ? "Checking…" : "Check availability"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <a className="text-link" href={"https://www.justwatch.com/" + region.toLowerCase() + "/search?" + new URLSearchParams({ q: title.title })} target="_blank" rel="noreferrer">Search JustWatch in this region <ArrowUpRight size={14} /></a>
      {availability && (
        <div className="provider-list">
          {([[ "Subscription", availability.streaming ], [ "Free", availability.free ?? [] ], [ "With ads", availability.ads ?? [] ], [ "Rent", availability.rent ], [ "Buy", availability.buy ]] as [string, WatchProvider[]][]).map(([label, providers]) => !!providers.length && (
            <div key={label} className="space-y-1 text-sm"><strong>{label}</strong><div className="flex flex-wrap gap-2">{providers.map((provider, i) => {
              const label = provider.name + (provider.price !== undefined && provider.currency ? ` · ${provider.price.toFixed(2)} ${provider.currency}` : "")
              return provider.url ? <a key={i} href={provider.url} target="_blank" rel="noreferrer" className="text-link">{label} <ArrowUpRight size={12} /></a> : <Badge key={i} variant="secondary">{label}</Badge>
            })}</div></div>
          ))}
          {availability.originalChannel && <p className="text-sm">Original network or web channel: <strong>{availability.originalChannel}</strong> (TVmaze; regional availability not verified).</p>}
          {![availability.streaming, availability.rent, availability.buy, availability.free ?? [], availability.ads ?? []].some(items => items.length) && <p role="status" className="text-sm text-muted-foreground">No confirmed offers were returned. Search Google or JustWatch for more options; this does not mean the title is unavailable.</p>}
          {availability.sourceStatus?.some(source => source.state === "not configured") && <p className="text-xs text-muted-foreground">Broader provider listings are limited until the server has a streaming API key. The regional JustWatch search is still available.</p>}
          {availability.sourceStatus?.some(source => source.state === "unavailable") && <p className="text-xs text-muted-foreground">Some sources could not be checked: {availability.sourceStatus.filter(source => source.state === "unavailable").map(source => source.name).join(", ")}.</p>}
          {!!availability.sources?.length && <p className="text-xs text-muted-foreground">Sources: {availability.sources.map((source, i) => <span key={source}>{i > 0 && " · "}{source === "Watchmode" ? <a href="https://www.watchmode.com/" target="_blank" rel="noreferrer" className="text-link">Watchmode</a> : source === "Streaming Availability API" ? <a href="https://www.movieofthenight.com/" target="_blank" rel="noreferrer" className="text-link">Streaming Availability API</a> : source}</span>)}. Prices and availability can change.</p>}
        </div>
      )}
    </div>
  )
}
