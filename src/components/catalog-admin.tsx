"use client"

import { useEffect, useState } from "react"
import { Database, RefreshCw, Film, Tv, Clock } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { fetchJson, jsonPost } from "@/lib/client-api"

type Source = { key: string; enabled: boolean; attempted: string | null; succeeded: string | null; error: string | null; retryAt: string | null; added: number; updated: number; checked: number; fresh: boolean }
type Coverage = { total: number; indexed: number; attempted: number; complete: number; artwork: number; due: number; retrying: number; staleJobs: number; remaining: number; unindexed: number; unattempted: number }
type Status = { metadata?: { enabled: boolean; queued: number; movies: Coverage; tv: Coverage; bytes: number }; enabled: boolean; running: boolean; next: string | null; pendingTV: number; indexedMovies: number; indexedTV: number; sources: Source[]; totals: { movies: number; tv: number; ratedMovies: number; ratedTV: number } }
const sourceNames: Record<string, { name: string; description: string }> = {
  wikimedia: { name: "Wikipedia + Wikidata", description: "Film releases, dates and genres · no API key required" },
  tvmaze: { name: "TVmaze", description: "Series releases, updated episodes and audience ratings · no API key required" },
}
const stamp = (value: string | null) => value ? new Date(value).toLocaleString() : "Not yet"
const count = (value: number) => value.toLocaleString()

function LibraryCoverage({ label, data }: { label: string; data: Coverage }) {
  const percent = data.total ? 100 * data.complete / data.total : 0
  return <div className="space-y-2 rounded-lg border p-3">
    <div className="flex items-baseline justify-between gap-2"><h4 className="font-semibold">{label}</h4><span className="text-xs text-muted-foreground">{percent.toFixed(2)}%</span></div>
    <p className="text-xl font-bold">{count(data.complete)} <span className="text-sm font-normal text-muted-foreground">/ {count(data.total)} ready</span></p>
    <progress className="h-2 w-full accent-primary" value={data.complete} max={Math.max(1, data.total)} aria-label={`${label} with poster and synopsis`} />
    <dl className="grid grid-cols-2 gap-2 text-xs">
      {[["Posters", data.artwork], ["Still incomplete", data.remaining], ["Never attempted", data.unattempted], ["Awaiting indexing", data.unindexed], ["Due jobs", data.due], ["Retrying jobs", data.retrying]].map(([name, value]) => <div key={name}><dt className="text-muted-foreground">{name}</dt><dd className="font-semibold">{count(Number(value))}</dd></div>)}
    </dl>
  </div>
}

export function CatalogAdmin() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const next = await fetchJson<Status>("/api/admin/catalog", { signal: controller.signal, cache: "no-store" })
        if (!controller.signal.aborted) { setStatus(next); setError("") }
      } catch (failure) { if (!controller.signal.aborted) setError((failure as Error).message) }
    }
    void load()
    const timer = setInterval(() => void load(), 5000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [])
  async function refresh() {
    setBusy(true)
    setError("")
    try { setStatus(await fetchJson<Status>("/api/admin/catalog", jsonPost({}))) }
    catch (failure) { setError((failure as Error).message) }
    finally { setBusy(false) }
  }

  return <div className="space-y-4">
    <Card className="p-5 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2"><Database className="size-5" /><h2 className="text-lg font-bold">Live discovery catalog</h2></div>
          <p className="max-w-prose text-sm text-muted-foreground">MovieRoll checks live public data sources automatically while the server is running. Refresh now to fetch the latest batch immediately. Existing titles remain available during network outages.</p>
          <div className="flex flex-wrap gap-2"><Badge variant="secondary">{status?.running ? "Updating now" : status?.enabled ? "Automatic refresh enabled" : status ? "Automatic refresh disabled" : "Checking status"}</Badge><Badge variant="outline">Independent catalog</Badge></div>
        </div>
        <Button onClick={() => void refresh()} disabled={!status?.enabled || status.running || busy}><RefreshCw className={status?.running || busy ? "animate-spin" : ""} />{status?.running || busy ? "Refreshing…" : "Refresh now"}</Button>
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      {status && <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Film className="size-4" /> Movies</div><p className="mt-1 text-2xl font-bold">{count(status.totals.movies)}</p><p className="text-xs text-muted-foreground">{count(status.totals.ratedMovies)} rated · {count(status.indexedMovies)} live records</p></div>
        <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Tv className="size-4" /> TV series</div><p className="mt-1 text-2xl font-bold">{count(status.totals.tv)}</p><p className="text-xs text-muted-foreground">{count(status.totals.ratedTV)} rated · {count(status.indexedTV)} live records</p></div>
        <div className="rounded-lg border p-3"><div className="flex items-center gap-2 text-sm text-muted-foreground"><Clock className="size-4" /> Next refresh</div><p className="mt-1 text-sm font-bold">{status.running ? "In progress" : status.enabled ? stamp(status.next) : "Disabled"}</p><p className="text-xs text-muted-foreground">{count(status.pendingTV)} TV updates queued</p></div>
      </div>}
    </Card>
    {status?.metadata && <Card className="p-5 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Local artwork and synopsis library</h3><Badge variant="secondary">{status.metadata.enabled ? "Downloads enabled" : "Downloads paused"}</Badge></div>
      <p className="text-sm text-muted-foreground">Only titles with a matching downloaded poster and synopsis are available in discovery. Due jobs include scheduled refreshes of previously downloaded titles.</p>
      <div className="grid gap-3 sm:grid-cols-2"><LibraryCoverage label="Movies" data={status.metadata.movies} /><LibraryCoverage label="TV series" data={status.metadata.tv} /></div>
      <p className="text-xs text-muted-foreground">{count(status.metadata.queued)} current indexed jobs · {count(status.metadata.movies.staleJobs + status.metadata.tv.staleJobs)} older jobs excluded from coverage · {(status.metadata.bytes / 1024 / 1024).toFixed(1)} MB stored artwork</p>
    </Card>}
    {status?.sources.map(source => <Card key={source.key} className="gap-3 p-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold">{sourceNames[source.key]?.name ?? source.key}</h3><p className="text-sm text-muted-foreground">{sourceNames[source.key]?.description}</p></div><Badge variant={source.error ? "destructive" : "secondary"}>{!status.enabled ? "Refresh disabled" : !source.enabled ? "Source disabled" : source.error ? "Refresh error" : source.fresh ? "Up to date" : source.succeeded ? "Refresh overdue" : "Awaiting first refresh"}</Badge></div>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Last successful batch</p><p>{stamp(source.succeeded)}</p></div>
        <div><p className="text-xs text-muted-foreground">Last attempted</p><p>{stamp(source.attempted)}</p></div>
        <div><p className="text-xs text-muted-foreground">Live records added</p><p>{count(source.added)}</p></div>
        <div><p className="text-xs text-muted-foreground">Records updated</p><p>{count(source.updated)}</p></div>
      </div>
      {source.error && <p role="status" className="text-sm text-destructive">{source.error} · {source.retryAt ? `Provider retry allowed after ${stamp(source.retryAt)}. Manual refresh respects this limit.` : "The next eligible automatic refresh will retry."}</p>}
    </Card>)}
    <p className="text-xs text-muted-foreground">Fresh films without audience scores are included in Recent releases and the Any rating filter. Source coverage varies.</p>
  </div>
}
