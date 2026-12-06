"use client"

import { useEffect, useState } from "react"
import type { MovieMetadata, TitleType } from "@/lib/titles"

const requests = new Map<string, { expires: number; promise: Promise<MovieMetadata>; data?: MovieMetadata }>()
const queue: { key: string; priority: boolean; run: () => void }[] = []
let activeRequests = 0

function drain() {
  while (activeRequests < 4 && queue.length) {
    const urgent = queue.findIndex(job => job.priority)
    // Keep room for a roll or an opened title even when a long shelf is loading.
    if (urgent < 0 && activeRequests >= 2) return
    queue.splice(urgent < 0 ? 0 : urgent, 1)[0].run()
  }
}

function metadataQuery(type: TitleType, id: number | null | undefined, name?: string, year?: number | null) {
  const params = new URLSearchParams({ type, tmdbId: String(id ?? "") })
  if (name !== undefined && year !== undefined) {
    params.set("name", name)
    params.set("year", year === null ? "" : String(year))
  }
  return params.toString()
}

export function prefetchMovieMetadata(type: TitleType, id: number, priority = false, force = false, name?: string, year?: number | null) {
  const key = metadataQuery(type, id, name, year)
  const cached = requests.get(key)
  if (!force && cached && cached.expires > Date.now()) {
    if (priority) {
      const job = queue.find(job => job.key === key)
      if (job) { job.priority = true; drain() }
    }
    return cached.promise
  }
  if (requests.size >= 500) requests.delete(requests.keys().next().value!)
  const promise = new Promise<MovieMetadata>((resolve, reject) => {
    let attempts = 0
    const enqueue = () => {
      queue.push(job)
      drain()
    }
    const job = { key, priority, run: () => {
      activeRequests++
      attempts++
      void (async () => {
        try {
          const response = await fetch(`/api/titles/metadata?${key}`, { signal: AbortSignal.timeout(45000) })
          if (response.ok) { resolve(await response.json() as MovieMetadata); return }
          if ([429, 502, 503].includes(response.status) && attempts < 3) {
            const delay = Math.min(60, Math.max(2, Number(response.headers.get("Retry-After")) || 4))
            // Release the queue slot while the provider recovers.
            setTimeout(enqueue, delay * 1000)
            return
          }
          reject(new Error("Metadata is unavailable"))
        } catch (error) {
          if (attempts < 3) setTimeout(enqueue, 4000 * attempts)
          else reject(error)
        } finally { activeRequests--; drain() }
      })()
    } }
    enqueue()
  })
  const entry: { expires: number; promise: Promise<MovieMetadata>; data?: MovieMetadata } = { expires: Infinity, promise }
  requests.set(key, entry)
  void promise.then(result => { entry.data = result; entry.expires = Date.now() + (result.posterPath && result.overview ? 30 * 60_000 : 60_000) }, () => { if (requests.get(key) === entry) requests.delete(key) })
  return promise
}

export function useMovieMetadata(type: TitleType, id: number | null | undefined, enabled: boolean, priority = false, name?: string, year?: number | null) {
  const key = metadataQuery(type, id, name, year)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: string; attempt: number; data: MovieMetadata | null } | null>(() => {
    const cached = requests.get(key)
    return cached?.data && cached.expires > Date.now() ? { key, attempt: 0, data: cached.data } : null
  })
  useEffect(() => {
    if (!id || !enabled) return
    let active = true
    void prefetchMovieMetadata(type, id, priority, attempt > 0, name, year).then(data => { if (active) setResult({ key, attempt, data }) }, () => { if (active) setResult({ key, attempt, data: null }) })
    return () => { active = false }
  }, [type, id, key, enabled, priority, attempt, name, year])
  const current = result?.key === key && result.attempt === attempt
  return { data: current ? result.data : null, loading: !!id && enabled && !current, retry: () => setAttempt(value => value + 1) }
}
