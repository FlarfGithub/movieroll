"use client"

import { useEffect, useRef, useState } from "react"
import { useMovieMetadata } from "@/hooks/use-movie-metadata"
import type { TitleType } from "@/lib/titles"
import { cn } from "@/lib/utils"

export function TitleSynopsis({ type, id, title, year, overview, className }: {
  type: TitleType; id: number | null; title: string; year: number | null; overview?: string | null; className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!id || overview || !ref.current) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect() }
    }, { rootMargin: "280px" })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [id, overview])
  const { data, loading } = useMovieMetadata(type, id, !!id && !overview && visible, false, title, year)
  const description = data?.overview || overview
  return <span ref={ref} className={cn("title-preview", className)}>{description || (loading || !visible && id ? "Loading synopsis…" : "Synopsis not yet in the library.")}</span>
}
