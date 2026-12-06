"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ArrowUpRight, LoaderCircle, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TitlePoster } from "@/components/title-poster"
import { TitleSynopsis } from "@/components/title-synopsis"
import { warmTitle } from "@/lib/reel-preload"
import { PostComposer } from "@/components/post-composer"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { type Title, titlePath, titleUrl } from "@/lib/titles"

type SavedTitle = Pick<Title, "tmdbId" | "imdbId" | "type" | "title" | "year" | "rating" | "posterPath"> & { id: string; watchedAt?: Date | string | null; ratingSource?: string | null; overview?: string | null }

export function SavedGrid({ items, editable }: { items: SavedTitle[]; editable: boolean }) {
  return <div className="saved-grid">{items.map((item) => <SavedCard key={item.id} item={item} editable={editable} />)}</div>
}

function SavedCard({ item, editable }: { item: SavedTitle; editable: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [review, setReview] = useState(false)
  async function toggleWatched() {
    setBusy(true)
    try {
      await fetchJson("/api/watchlist/" + encodeURIComponent(item.id), { ...jsonPost({ watched: !item.watchedAt }), method: "PATCH" })
      setReview(false); router.refresh()
      toast.success(item.watchedAt ? "Marked unwatched." : "Marked watched. You can now post a review.")
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }

  async function remove() {
    setBusy(true)
    try {
      await fetchJson("/api/watchlist/" + encodeURIComponent(item.id), { method: "DELETE" })
      toast.success("Removed from your watchlist.")
      router.refresh()
    } catch (failure) {
      toast.error((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="saved-card">
      <TitlePoster path={item.posterPath} type={item.type} title={item.title} year={item.year} titleId={item.tmdbId} />
      <div className="min-w-0">
        <a className="inline-flex items-baseline gap-1 break-words text-sm font-bold hover:text-primary" href={titleUrl(item)} target="_blank" rel="noreferrer">
          {item.title}<ArrowUpRight size={13} className="shrink-0" />
        </a>
        <p className="text-xs text-muted-foreground">{[item.year, item.type === "movie" ? "Movie" : "TV series", item.rating === null ? "Unrated" : "★ " + item.rating.toFixed(1) + "/10"].filter(Boolean).join(" · ")}</p>
        {item.ratingSource && item.rating !== null && <p className="text-[11px] text-muted-foreground">{item.ratingSource}</p>}
        <TitleSynopsis type={item.type} id={item.tmdbId} title={item.title} year={item.year} overview={item.overview} />
        {item.watchedAt && <p className="text-xs font-semibold text-primary mt-2">Watched</p>}
        {editable && <div className="flex flex-wrap gap-2 mt-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => void toggleWatched()}>{item.watchedAt ? "Mark unwatched" : "Mark watched"}</Button>{item.watchedAt && <Button size="sm" onClick={() => setReview(!review)}>Write review</Button>}</div>}
        
        <Link className="text-link mt-2 text-xs" href={titlePath(item)} onPointerEnter={() => warmTitle(item)} onFocus={() => warmTitle(item)}>Details</Link>
      </div>
      {editable && <Button variant="ghost" size="icon" aria-label={"Remove " + item.title} disabled={busy} onClick={() => void remove()}>
        {busy ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
      </Button>}
      {editable && review && item.watchedAt && <div className="col-span-full w-full"><PostComposer watchlistId={item.id} title={item.title} onDone={() => setReview(false)} /></div>}
    </Card>
  )
}
