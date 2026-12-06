"use client"

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react"

const soundKey = "movieroll:reel-muted"
const soundEvent = "movieroll:reel-sound"
let memoryMuted = false

function getMuted() {
  try {
    return window.localStorage.getItem(soundKey) === "true"
  } catch {
    return memoryMuted
  }
}

function subscribe(update: () => void) {
  window.addEventListener("storage", update)
  window.addEventListener(soundEvent, update)
  return () => {
    window.removeEventListener("storage", update)
    window.removeEventListener(soundEvent, update)
  }
}

function getServerMuted() {
  return false
}

function tone(context: AudioContext, frequency: number, when: number, duration: number, volume: number, wave: OscillatorType) {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = wave
  oscillator.frequency.value = frequency
  envelope.gain.setValueAtTime(0.001, when)
  envelope.gain.exponentialRampToValueAtTime(volume, when + Math.min(0.008, duration / 4))
  envelope.gain.exponentialRampToValueAtTime(0.001, when + duration)
  oscillator.connect(envelope).connect(context.destination)
  oscillator.onended = () => {
    oscillator.disconnect()
    envelope.disconnect()
  }
  oscillator.start(when)
  oscillator.stop(when + duration)
}

export function useReelSound() {
  const muted = useSyncExternalStore(subscribe, getMuted, getServerMuted)
  const audio = useRef<AudioContext | null>(null)
  const lastTick = useRef(-1)

  useEffect(() => () => {
    const current = audio.current
    audio.current = null
    if (current && current.state !== "closed") void current.close().catch(() => {})
  }, [])

  const prepare = useCallback(() => {
    if (getMuted() || typeof AudioContext === "undefined") return
    try {
      const current = audio.current ?? new AudioContext()
      audio.current = current
      if (current.state === "suspended") void current.resume().catch(() => {})
    } catch {
      // The visual reel also works on devices without Web Audio.
    }
  }, [])

  const toggle = useCallback(() => {
    const next = !getMuted()
    memoryMuted = next
    try {
      window.localStorage.setItem(soundKey, String(next))
    } catch {
      // The preference remains available in memory when storage is disabled.
    }
    window.dispatchEvent(new Event(soundEvent))
    if (!next) prepare()
  }, [prepare])

  const tick = useCallback(() => {
    const current = audio.current
    if (!current || current.state !== "running" || getMuted()) return
    const now = current.currentTime
    if (now - lastTick.current < 0.045) return
    lastTick.current = now
    tone(current, 835, now, 0.055, 0.04, "triangle")
    tone(current, 210, now, 0.038, 0.023, "sine")
  }, [])

  const chime = useCallback(() => {
    const current = audio.current
    if (!current || current.state !== "running" || getMuted()) return
    const now = current.currentTime
    tone(current, 392, now, 0.2, 0.039, "sine")
    tone(current, 587.33, now + 0.08, 0.28, 0.042, "sine")
    tone(current, 783.99, now + 0.16, 0.29, 0.028, "triangle")
  }, [])

  return { muted, toggle, prepare, tick, chime }
}
