"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowDown, ArrowRight, Clapperboard, Film, RefreshCw, RotateCcw, Search, Shuffle, Star, Tv } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { RouletteDialog, SoundButton, type RouletteState } from "@/components/roulette-dialog"
import { TitlePoster } from "@/components/title-poster"
import { TitleSynopsis } from "@/components/title-synopsis"
import { useReelSound } from "@/hooks/use-reel-sound"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { prepareReel, warmTitle } from "@/lib/reel-preload"
import { titleGenres, type Title, type TitleType } from "@/lib/titles"
import type { CatalogFreshness } from "@/lib/catalog-sync"

const ratings = ["0", "5", "6", "7", "8", "9"]

const freshnessLabels: Record<CatalogFreshness, string> = { disabled: "Independent catalog", pending: "First live refresh pending", current: "Auto-updating catalog", partial: "Some sources delayed", stale: "Using saved catalog" }

export function Discovery({ initialTitle, options: initialOptions, stats: initialStats }: { initialTitle: Title | null; options: Record<TitleType, { genres: string[]; decades: string[]; years: string[] }>; stats: { movies: number; tv: number; readyMovies: number; readyTV: number; ratedMovies: number; ratedTV: number; live: boolean; autoSync: boolean; lastSync: string | null; freshness: CatalogFreshness } }) {
  const [options, setOptions] = useState(initialOptions)
  const [stats, setStats] = useState(initialStats)
  const [type, setType] = useState<TitleType>(initialTitle?.type ?? "movie")
  const [genre, setGenre] = useState("any")
  const [decade, setDecade] = useState("any")
  const [year, setYear] = useState("any")
  const [rating, setRating] = useState("any")
  const [modal, setModal] = useState<RouletteState | null>(initialTitle ? { view: "details", title: initialTitle } : null)
  const { muted, toggle, prepare, tick, chime } = useReelSound()
  const operation = useRef<{ id: number; controller: AbortController } | null>(null)
  const sequence = useRef(0)
  const lastTitle = useRef<Title | null>(null)
  const history = useRef<Record<TitleType, number[]>>({ movie: [], tv: [] })
  const lastFocus = useRef<HTMLElement | null>(null)
  const spinButton = useRef<HTMLButtonElement>(null)
  const hasFilters = genre !== "any" || decade !== "any" || year !== "any" || rating !== "any"

  useEffect(() => () => { operation.current?.controller.abort() }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden) return
      try {
        const next = await fetchJson<{ options: typeof initialOptions; stats: typeof initialStats }>("/api/catalog?mode=options", { signal: controller.signal, cache: "no-store" })
        if (controller.signal.aborted) return
        setOptions(next.options)
        setStats(next.stats)
        setGenre(value => next.options[type].genres.includes(value) ? value : "any")
        setYear(value => next.options[type].years.includes(value) ? value : "any")
        setDecade(value => next.options[type].decades.includes(value) ? value : "any")
      } catch { /* Keep the last working options when a refresh fails. */ }
    }
    const timer = setInterval(() => { void refresh() }, 120_000)
    return () => { clearInterval(timer); controller.abort() }
  }, [type])

  async function spin(trigger?: HTMLElement) {
    if (trigger) lastFocus.current = trigger
    else if (!lastFocus.current) lastFocus.current = spinButton.current
    operation.current?.controller.abort()
    const controller = new AbortController()
    const id = ++sequence.current
    operation.current = { id, controller }
    prepare()
    setModal({ view: "loading", type })

    try {
      const result = await fetchJson<{ title: Title; candidates: Title[]; historyError: boolean }>("/api/rolls", {
        ...jsonPost({
          type,
          genre: genre === "any" ? undefined : genre,
          decade: decade === "any" ? undefined : Number(decade),
          year: year === "any" ? undefined : Number(year),
          minRating: rating === "any" ? undefined : Number(rating),
          exclude: lastTitle.current?.type === type ? lastTitle.current.tmdbId : undefined,
          recent: history.current[type],
        }),
        signal: controller.signal,
      })
      if (operation.current?.id !== id) return
      setModal({ view: "loading", type, preparing: true })
      const prepared = await prepareReel(result.title, result.candidates, controller.signal)
      if (controller.signal.aborted || operation.current?.id !== id) return
      setModal({ view: "rolling", type, id, ...result, ...prepared })
    } catch (failure) {
      if (controller.signal.aborted || operation.current?.id !== id) return
      operation.current = null
      setModal({ view: "error", type, message: (failure as Error).message })
    }
  }

  const reveal = useCallback((result: Extract<RouletteState, { view: "rolling" }>) => {
    if (operation.current?.id !== result.id) return
    operation.current = null
    lastTitle.current = result.title
    history.current[result.title.type] = [result.title.tmdbId, ...history.current[result.title.type]].slice(0, 50)
    chime()
    setModal({ view: "result", title: result.title })
    if (result.historyError) toast.error("Your roll could not be added to your activity.")
  }, [chime])

  function close() {
    operation.current?.controller.abort()
    operation.current = null
    setModal(null)
  }

  function reset() {
    setGenre("any")
    setDecade("any")
    setYear("any")
    setRating("any")
    lastTitle.current = null
  }

  return (
    <div className="discovery">
      <header className="discovery-header">
        <h1>What’s playing<span>?</span></h1>
        <p>Set the mood, then spin the reel for a movie or series.</p>
        <div className="catalog-stat" title={`${(stats.movies + stats.tv).toLocaleString("en-US")} indexed titles; new artwork and synopses are downloaded in the background.`}><span className="catalog-dot" data-freshness={stats.freshness} />{(stats.readyMovies + stats.readyTV).toLocaleString("en-US")} ready titles <span>·</span> {freshnessLabels[stats.freshness]}</div>
      </header>

      <div className="studio">
        <section className="reel-stage" aria-labelledby="stage-title">
          <div className="stage-top">
            <div className="stage-format"><Clapperboard size={17} aria-hidden="true" /> {type === "movie" ? "Movie roulette" : "TV roulette"}</div>
            <SoundButton muted={muted} toggle={toggle} />
          </div>
          <div className="stage-content">
            <h2 id="stage-title">Leave it to<br />the reel<span>.</span></h2>
            <Button className="spin-button" size="lg" ref={spinButton} onClick={(event) => void spin(event.currentTarget)}>
              <Shuffle /> Spin the reel <ArrowRight className="spin-arrow" />
            </Button>
          </div>
        </section>

        <Card className="filter-deck">
          <div className="filter-heading">
            <h2>Roll settings</h2>
            {hasFilters && <Button variant="ghost" size="sm" onClick={reset} aria-label="Reset filters"><RotateCcw /> Reset</Button>}
          </div>
          <div className="filter-row">
            <div className="filter-field format-field">
              <span className="filter-caption" id="format-label">Format</span>
              <ToggleGroup type="single" value={type} aria-labelledby="format-label" onValueChange={(value) => {
                if (value !== "movie" && value !== "tv") return
                setType(value)
                if (!options[value].genres.includes(genre)) setGenre("any")
                if (!options[value].decades.includes(decade)) setDecade("any")
                if (!options[value].years.includes(year)) setYear("any")
              }} className="format-switch">
                <ToggleGroupItem value="movie" aria-label="Movies"><Film /> Movies</ToggleGroupItem>
                <ToggleGroupItem value="tv" aria-label="TV series"><Tv /> TV series</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <FilterPicker id="genre" label="Genre" value={genre} onChange={setGenre} placeholder="Any genre"
              options={options[type].genres.map((name) => [name, name.replaceAll("-", " ")])} />
            <FilterPicker id="decade" label="Decade" value={decade} onChange={(value) => { setDecade(value); if (value !== "any") setYear("any") }} placeholder="Any decade"
              options={options[type].decades.map((year) => [year, year + "s"])} />
            <FilterPicker id="year" label="Release year" value={year} onChange={(value) => { setYear(value); if (value !== "any") setDecade("any") }} placeholder="Any year"
              options={options[type].years.map((value) => [value, value])} />
            <FilterPicker id="rating" label="Minimum rating" value={rating} onChange={setRating} placeholder="Any rating"
              options={ratings.map((value) => [value, value === "0" ? "Rated titles only" : value + "+ / 10"])} />
            <p className="col-span-full text-xs text-muted-foreground">Every pick has a downloaded poster and synopsis. The library grows as downloads finish.</p>
            {hasFilters && <Button variant="outline" className="filter-spin" onClick={(event) => void spin(event.currentTarget)}><Shuffle /> Spin with filters</Button>}
          </div>
        </Card>
      </div>

      <TitleSearch key={type} type={type} onChoose={(title, button) => {
        lastFocus.current = button
        setModal({ view: "details", title })
      }} />

      <LiveShelf key={type} type={type} onChoose={(title, button) => {
        lastFocus.current = button
        setModal({ view: "details", title })
      }} />

      <RouletteDialog state={modal} close={close} restoreFocus={() => (lastFocus.current ?? spinButton.current)?.focus()}
        muted={muted} toggle={toggle} tick={tick} reveal={reveal} spin={() => void spin()} />
    </div>
  )
}

function FilterPicker({ id, label, value, onChange, placeholder, options }: {
  id: string; label: string; value: string; onChange: (value: string) => void; placeholder: string; options: [string, string][]
}) {
  return (
    <div className="filter-field">
      <Label className="filter-caption" htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="filter-select"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="any">{placeholder}</SelectItem>
          {options.map(([key, text]) => <SelectItem key={key} value={key}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

type SearchResults = { items: Title[]; total: number; page: number; hasMore: boolean }
function TitleSearch({ type, onChoose }: { type: TitleType; onChoose: (title: Title, trigger: HTMLButtonElement) => void }) {
  const [query, setQuery] = useState("")
  const [searchYear, setSearchYear] = useState("")
  const [submitted, setSubmitted] = useState("")
  const [submittedYear, setSubmittedYear] = useState("")
  const [results, setResults] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function search(term: string, page = 1, releaseYear = searchYear) {
    pending.current?.abort()
    const controller = new AbortController()
    pending.current = controller
    setSubmitted(term)
    setSubmittedYear(releaseYear)
    setLoading(true)
    setError("")
    setResults(null)
    try {
      const params = new URLSearchParams({ type, q: term, page: String(page) })
      if (releaseYear) params.set("year", releaseYear)
      const response = await fetchJson<SearchResults>("/api/titles/search?" + params, { signal: controller.signal })
      if (!controller.signal.aborted) setResults(response)
    } catch (failure) {
      if (!controller.signal.aborted) setError((failure as Error).message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return <section className="mt-8 grid gap-3" aria-labelledby="title-search-heading">
    <h2 id="title-search-heading" className="text-xl font-bold">Find a {type === "movie" ? "movie" : "TV series"}</h2>
    <form className="flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); if (query.trim().length >= 2) void search(query.trim()) }}>
      <Input className="h-10 min-w-0 flex-1" type="search" value={query} onChange={event => setQuery(event.target.value)} minLength={2} maxLength={120} required placeholder={type === "movie" ? "Search movie titles" : "Search TV series"} aria-label="Search titles" />
      <Input className="h-10 w-28" type="number" min={1920} max={new Date().getFullYear() + 1} step={1} value={searchYear} onChange={event => setSearchYear(event.target.value)} placeholder="Year" aria-label="Optional release year" />
      <Button type="submit" className="h-10" disabled={loading || query.trim().length < 2}><Search /> Search</Button>
      {(submitted || error) && <Button type="button" className="h-10" variant="outline" onClick={() => { pending.current?.abort(); setLoading(false); setQuery(""); setSearchYear(""); setSubmitted(""); setSubmittedYear(""); setResults(null); setError("") }}>Clear</Button>}
    </form>
    {loading && <p role="status" className="text-sm text-muted-foreground">Searching the catalog…</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {results && <>
      <p role="status" className="text-sm text-muted-foreground">{results.total.toLocaleString()} results for “{submitted}”{submittedYear && ` (${submittedYear})`}</p>
      {!results.total && <p className="text-sm text-muted-foreground">No ready titles found. Try another name or leave the year blank; more titles become available as downloads finish.</p>}
      <div className="poster-grid">
        {results.items.map(title => <button type="button" className="poster-card" key={title.tmdbId} onPointerEnter={() => warmTitle(title)} onFocus={() => warmTitle(title)} onClick={event => onChoose(title, event.currentTarget)}>
          <span className="poster-frame"><TitlePoster path={title.posterPath} type={title.type} title={title.title} year={title.year} titleId={title.tmdbId} />{title.rating !== null && <span className="poster-score"><Star aria-hidden="true" /> {title.rating.toFixed(1)}</span>}</span>
          <span className="poster-name">{title.title}</span><span className="poster-subline">{[title.year, titleGenres(title)[0]].filter(Boolean).join(" · ")}</span>
          <TitleSynopsis type={title.type} id={title.tmdbId} title={title.title} year={title.year} overview={title.overview} />
        </button>)}
      </div>
      {results.total > 24 && <div className="flex items-center gap-3"><Button variant="outline" disabled={results.page <= 1} onClick={() => void search(submitted, results.page - 1, submittedYear)}>Previous</Button><span className="text-sm">Page {results.page}</span><Button variant="outline" disabled={!results.hasMore || results.page >= 1000} onClick={() => void search(submitted, results.page + 1, submittedYear)}>Next</Button></div>}
    </>}
  </section>
}

function LiveShelf({ type, onChoose }: { type: TitleType; onChoose: (title: Title, trigger: HTMLButtonElement) => void }) {
  const [titles, setTitles] = useState<Title[] | null>(null)
  const [error, setError] = useState("")
  const [expanded, setExpanded] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [mode, setMode] = useState<"featured" | "latest">("featured")

  useEffect(() => {
    const controller = new AbortController()
    function load() {
      void fetchJson<Title[]>("/api/catalog?type=" + type + "&mode=" + mode, { signal: controller.signal }).then((items) => {
        if (!controller.signal.aborted) { setTitles(items); setError("") }
      }).catch((failure) => {
        if (!controller.signal.aborted) setError((failure as Error).message)
      })
    }
    load()
    const timer = setInterval(load, 120_000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [type, attempt, mode])

  const displayed = expanded ? titles : titles?.slice(0, 6)

  return (
    <section className="live-shelf" id="now-trending" aria-labelledby="shelf-title">
      <div className="section-heading">
        <div>
          <h2 id="shelf-title">{mode === "latest" ? "Recent releases" : "On the marquee"}</h2>
          <p>{mode === "latest" ? "Newest known releases, including titles awaiting audience ratings." : `Featured ${type === "movie" ? "movies" : "series"} from the discovery catalog.`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => { setTitles(null); setError(""); setExpanded(false); setMode(mode === "featured" ? "latest" : "featured") }}>{mode === "featured" ? "Recent releases" : "Featured titles"}</Button>
        {!!titles && titles.length > 6 && <Button variant="ghost" className="shelf-more" aria-expanded={expanded} aria-controls="shelf-titles" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : "See more"} <ArrowDown className={expanded ? "rotate-180" : ""} />
        </Button>}
        </div>
      </div>
      {error ? (
        <div className="shelf-feedback">
          <p role="status">{error}</p>
          <Button variant="outline" onClick={() => { setError(""); setAttempt(attempt + 1) }}><RefreshCw /> Retry catalog</Button>
        </div>
      ) : (
        <div className="poster-grid" id="shelf-titles" aria-busy={!titles}>
          {titles === null && Array.from({ length: 6 }, (_, index) => <Skeleton className="shelf-skeleton" key={index} />)}
          {titles?.length === 0 && <p className="text-sm text-muted-foreground">No matching titles have finished downloading yet. Check back as the library grows.</p>}
          {displayed?.map((title) => (
            <button type="button" className="poster-card" key={title.tmdbId} onPointerEnter={() => warmTitle(title)} onFocus={() => warmTitle(title)} onClick={(event) => onChoose(title, event.currentTarget)}>
              <span className="poster-frame">
                <TitlePoster path={title.posterPath} type={title.type} title={title.title} year={title.year} titleId={title.tmdbId} />
                {title.rating !== null && <span className="poster-score"><Star aria-hidden="true" /> {title.rating.toFixed(1)}<span className="sr-only"> out of 10</span></span>}
                {mode === "latest" && title.rating === null && <span className="poster-score">Unrated</span>}
              </span>
              <span className="poster-name">{title.title}</span>
              <span className="poster-subline">{[mode === "latest" && title.releaseDate ? title.releaseDate : title.year, titleGenres(title)[0]].filter(Boolean).join(" · ")}</span>
              <TitleSynopsis type={title.type} id={title.tmdbId} title={title.title} year={title.year} overview={title.overview} />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
