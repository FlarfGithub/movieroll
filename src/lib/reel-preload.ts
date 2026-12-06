"use client"

import { prefetchMovieMetadata } from "@/hooks/use-movie-metadata"
import { posterUrl, type Title } from "@/lib/titles"

const decoded = new Map<string, HTMLImageElement>()
const decoding = new Map<string, Promise<string | null>>()

function decodePoster(path: string | null | undefined): Promise<string | null> {
  const url = posterUrl(path)
  if (!url) return Promise.resolve(null)
  if (decoded.has(url)) return Promise.resolve(url)
  const pending = decoding.get(url)
  if (pending) return pending
  const promise = new Promise<string | null>(resolve => {
    const image = new Image()
    let settled = false
    const finish = (ready: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      image.onload = null
      image.onerror = null
      if (ready) {
        if (decoded.size >= 96) decoded.delete(decoded.keys().next().value!)
        decoded.set(url, image)
      }
      resolve(ready ? url : null)
    }
    const timer = setTimeout(() => finish(false), 5000)
    image.onload = () => { void image.decode().then(() => finish(true), () => finish(false)) }
    image.onerror = () => finish(false)
    image.src = url
  })
  decoding.set(url, promise)
  void promise.finally(() => decoding.delete(url))
  return promise
}

// Fetch the synopsis ahead of opening a title, sharing the same request as its card.
export function warmTitle(title: Pick<Title, "type" | "tmdbId" | "posterPath" | "title" | "year"> & { overview?: string | null }) {
  void decodePoster(title.posterPath)
  if (title.posterPath && title.overview?.trim()) return
  void prefetchMovieMetadata(title.type, title.tmdbId, true, false, title.title, title.year).then(data => decodePoster(data.posterPath), () => null)
}

export async function prepareReel(winner: Title, candidates: Title[], signal: AbortSignal) {
  // Keep the original random winner. Only the decorative reel positions may repeat.
  const extras = candidates.filter(item => item.tmdbId !== winner.tmdbId)
  const pool = [winner, ...extras.slice(0, 7)]
  const prepared = new Map(pool.map(item => [item.tmdbId, { ...item, posterPath: null } as Title]))
  let finished = false
  let finish: () => void = () => {}
  const ready = new Promise<void>(resolve => {
    finish = () => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    const timer = setTimeout(finish, 6500)
    if (signal.aborted) finish()
    else signal.addEventListener("abort", finish, { once: true })
  })
  const jobs = pool.map(async (item) => {
    const update = (patch: Partial<Title>) => {
      if (finished) return
      prepared.set(item.tmdbId, { ...prepared.get(item.tmdbId)!, ...patch })
      const pick = prepared.get(winner.tmdbId)!
      const count = pool.slice(1).filter(extra => prepared.get(extra.tmdbId)?.posterPath).length
      // Start as soon as the winner and enough varied artwork are ready.
      if (pick.posterPath && pick.overview && count >= Math.min(4, pool.length - 1)) finish()
    }
    const path = await decodePoster(item.posterPath)
    if (path) update({ posterPath: path })
  })
  // Don't hold the reel for a missing title or a temporarily busy provider.
  void Promise.allSettled(jobs).then(finish)
  await ready
  const title = prepared.get(winner.tmdbId)!
  const loaded = pool.slice(1).map(item => prepared.get(item.tmdbId)!).filter(item => item.posterPath)
  if (!title.posterPath || !title.overview?.trim()) throw new Error("The reel could not load its artwork. Please try again.")
  // Only decoded images enter the animation; a small pool may repeat.
  return { title, candidates: [title, ...loaded] }
}
