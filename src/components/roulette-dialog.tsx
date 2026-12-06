"use client"

import { useCallback, useLayoutEffect, useRef } from "react"
import { CircleAlert, Clapperboard, FastForward, RotateCw, Volume2, VolumeX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { TitleDetails } from "@/components/title-dialog"
import { TitlePoster } from "@/components/title-poster"
import type { Title, TitleType } from "@/lib/titles"

export type RouletteState =
  | { view: "loading"; type: TitleType; preparing?: boolean }
  | { view: "rolling"; type: TitleType; id: number; title: Title; candidates: Title[]; historyError: boolean }
  | { view: "result"; title: Title }
  | { view: "details"; title: Title }
  | { view: "error"; type: TitleType; message: string }

export function SoundButton({ muted, toggle }: { muted: boolean; toggle: () => void }) {
  const Icon = muted ? VolumeX : Volume2
  return (
    <Button className="sound-button" variant="outline" type="button" aria-pressed={!muted} aria-label={muted ? "Sound off" : "Sound on"} onClick={toggle}>
      <Icon aria-hidden="true" /> <span>Sound {muted ? "off" : "on"}</span>
    </Button>
  )
}

export function RouletteDialog({ state, close, restoreFocus, muted, toggle, tick, reveal, spin }: {
  state: RouletteState | null
  close: () => void
  restoreFocus: () => void
  muted: boolean
  toggle: () => void
  tick: () => void
  reveal: (state: Extract<RouletteState, { view: "rolling" }>) => void
  spin: () => void
}) {
  const finish = useCallback(() => {
    if (state?.view === "rolling") reveal(state)
  }, [state, reveal])

  const artwork = state?.view === "details" || state?.view === "result"
  const titleRef = useRef<HTMLHeadingElement | null>(null)

  useLayoutEffect(() => {
    if (state?.view === "result") titleRef.current?.focus()
  }, [state?.view])

  return (
    <Dialog open={state !== null} onOpenChange={(open) => { if (!open) close() }}>
      {state && (
        <DialogContent
          className={artwork ? "title-dialog" : "roulette-dialog"}
          onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus() }}
        >
          {artwork ? (
            <div className={state.view === "result" ? "reel-result" : "title-details"}>
              {state.view === "result" && <div className="result-label"><Clapperboard size={15} /> THE REEL PICKED</div>}
              <TitleDetails key={state.title.type + "-" + state.title.tmdbId} title={state.title} onRoll={spin} titleRef={titleRef} />
            </div>
          ) : (
            <>
              <div className="roulette-heading">
                <div>
                  <DialogTitle>{state.type === "movie" ? "Movie roulette" : "TV roulette"}</DialogTitle>
                  <DialogDescription>Watch the title under the marker.</DialogDescription>
                </div>
                <SoundButton muted={muted} toggle={toggle} />
              </div>

              {state.view === "loading" && <>
                <div className="reel-window" aria-hidden="true">
                  <div className="reel-placeholder">{Array.from({ length: 7 }, (_, index) => <Skeleton className="reel-slot" key={index} />)}</div>
                  <span className="reel-marker" />
                </div>
                <p className="roulette-status" role="status">{state.preparing ? "Preparing posters and the result…" : "Finding matching titles…"}</p>
              </>}
              {state.view === "rolling" && <>
                <ReelTrack key={state.id} title={state.title} candidates={state.candidates} tick={tick} onFinish={finish} />
                <div className="roulette-footer">
                  <p className="roulette-status" role="status">Spinning the reel…</p>
                  <Button variant="ghost" onClick={finish}><FastForward /> Reveal now</Button>
                </div>
              </>}
              {state.view === "error" && (
                <div className="roulette-error">
                  <p role="alert"><CircleAlert /> {state.message}</p>
                  <div>
                    <DialogClose asChild><Button variant="outline">Back to settings</Button></DialogClose>
                    <Button onClick={spin}><RotateCw /> Try again</Button>
                  </div>
                </div>
              )}
            </>
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}

const openingIndex = 3
const landingIndex = 29
const duration = 3900

function buildTrack(title: Title, candidates: Title[]) {
  const extras = candidates.filter((candidate) => candidate.tmdbId !== title.tmdbId)
  return Array.from({ length: landingIndex + 5 }, (_, position) =>
    position === landingIndex || extras.length === 0 ? title : extras[position % extras.length])
}

function ReelTrack({ title, candidates, tick, onFinish }: {
  title: Title; candidates: Title[]; tick: () => void; onFinish: () => void
}) {
  const track = useRef<HTMLDivElement>(null)
  const titles = buildTrack(title, candidates)

  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    const start = node.children[openingIndex] as HTMLElement
    const winner = node.children[landingIndex] as HTMLElement
    const first = node.children[0] as HTMLElement
    const second = node.children[1] as HTMLElement
    const from = -(start.offsetLeft + start.offsetWidth / 2)
    const to = -(winner.offsetLeft + winner.offsetWidth / 2)
    const stride = second.offsetLeft - first.offsetLeft
    const move = (offset: number) => { node.style.transform = "translate3d(" + offset + "px, 0, 0)" }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    move(from)
    let stamp: number | undefined
    let frame = 0
    let hold = 0
    let slot = openingIndex
    let started = false
    let cancelled = false

    function step(now: number) {
      stamp ??= now
      if (reduced.matches) {
        move(to)
        onFinish()
        return
      }

      const progress = Math.min(1, (now - stamp) / duration)
      const offset = from + (to - from) * (1 - (1 - progress) ** 3.65)
      move(offset)

      const selected = Math.round((-offset - first.offsetWidth / 2) / stride)
      if (selected !== slot) {
        slot = selected
        tick()
      }

      if (progress === 1) {
        winner.dataset.selected = "true"
        hold = window.setTimeout(onFinish, 300)
      } else {
        frame = requestAnimationFrame(step)
      }
    }

    // Check the actual reel images as well as the preloaded browser cache. Any image
    // that fails to decode by the deadline stays a fixed placeholder for this spin.
    const images = Array.from(node.querySelectorAll("img"))
    const ready = new Set<HTMLImageElement>()
    function begin() {
      if (started || cancelled) return
      started = true
      window.clearTimeout(deadline)
      for (const image of ready) image.dataset.ready = "true"
      if (reduced.matches || candidates.length === 1) {
        move(to)
        hold = window.setTimeout(onFinish, 220)
        return
      }
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(step) })
    }
    const deadline = window.setTimeout(begin, 1200)
    void Promise.allSettled(images.map(async image => {
      await image.decode()
      if (!started && !cancelled) ready.add(image)
    })).then(begin)
    return () => {
      cancelled = true
      window.clearTimeout(deadline)
      window.clearTimeout(hold)
      cancelAnimationFrame(frame)
    }
  }, [candidates.length, onFinish, tick])

  return (
    <div className="reel-window" aria-hidden="true">
      <div className="reel-track" ref={track}>
        {titles.map((item, index) => (
          <div className="reel-slot" key={item.tmdbId + "-" + index}>
            <TitlePoster path={item.posterPath} type={item.type} title={item.title} eager small frozen />
            <span>{item.title}</span>
          </div>
        ))}
      </div>
      <span className="reel-marker" />
    </div>
  )
}
