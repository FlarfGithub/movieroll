"use client"

import { Film, Tv } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useMovieMetadata } from "@/hooks/use-movie-metadata"
import { posterUrl, type TitleType } from "@/lib/titles"
import { cn } from "@/lib/utils"

export function TitlePoster({ path, type, title, titleId, year, className, eager = false, small = false, frozen = false }: {
  path?: string | null; type: TitleType; title?: string; titleId?: number | null; year?: number | null; className?: string; eager?: boolean; small?: boolean; frozen?: boolean
}) {
  const frame = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  const local = posterUrl(path, small ? "w92" : "w342")
  const [failed, setFailed] = useState<string[]>([])
  const retried = useRef(new Set<string>())
  const retryTimers = useRef(new Set<ReturnType<typeof setTimeout>>())
  useEffect(() => {
    const timers = retryTimers.current
    return () => { for (const timer of timers) clearTimeout(timer); timers.clear() }
  }, [])
  const needsLookup = !frozen && !!titleId && (!local || failed.includes(local))
  useEffect(() => {
    if (!needsLookup || eager || !frame.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
    }, { rootMargin: "280px" })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [needsLookup, eager])
  const { data } = useMovieMetadata(type, titleId, needsLookup && (visible || eager), eager, title, year)
  const source = (frozen ? [local] : [local, posterUrl(data?.posterPath), posterUrl(data?.alternatePoster)]).find(url => url && !failed.includes(url))
  const Icon = type === "movie" ? Film : Tv
  function imageFailed(url: string) {
    setFailed(previous => previous.includes(url) ? previous : [...previous, url])
    if (frozen) return
    if (retried.current.has(url)) return
    retried.current.add(url)
    const timer = setTimeout(() => {
      retryTimers.current.delete(timer)
      setFailed(previous => previous.filter(item => item !== url))
    }, 15_000)
    retryTimers.current.add(timer)
  }

  if (frozen) return (
    <span className={cn("title-poster", className)}>
      <span className="poster-fallback"><Icon aria-hidden="true" /></span>
      {source && <img src={source} alt="" loading="eager" decoding="async" />}
    </span>
  )

  return (
    <span ref={frame} className={cn("title-poster", className)}>
      {source ? <img src={source} alt="" loading={eager ? "eager" : "lazy"} decoding="async" onError={() => imageFailed(source)} /> : <span className="poster-fallback"><Icon aria-hidden="true" />{title && !small && <span>{title}</span>}</span>}
    </span>
  )
}
