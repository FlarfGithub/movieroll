import { NextResponse } from "next/server"
import { takeAttempt } from "./credentials"

export function apiError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: status === 429 ? { "Retry-After": "60" } : undefined })
}

// Account-scoped throttles cannot be bypassed by sending a different forwarded IP header.
export function allowMutation(userId: string, action: string, maximum = 60) {
  return takeAttempt("mutation:" + action + ":" + userId, maximum, 60_000)
}

export function pageNumber(value: string | null | undefined) {
  const page = Number(value)
  return Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1
}

export async function readBody(request: Pick<Request, "headers" | "body">, limit = 8192): Promise<string | null> {
  const length = request.headers.get("content-length")
  if (!request.body || (length !== null && (!/^\d+$/.test(length) || Number(length) > limit))) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder("utf-8", { fatal: true })
  let size = 0
  let body = ""
  // A single deadline covers the entire stream, including clients that send one byte at a time.
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Request body timed out")), 5000)
  })
  try {
    while (true) {
      const { value, done } = await Promise.race([reader.read(), deadline])
      if (done) return body + decoder.decode()
      size += value.byteLength
      if (size > limit) return null
      body += decoder.decode(value, { stream: true })
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

export async function readJson(request: Request, limit = 8192): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return null
  const body = await readBody(request, limit)
  try { return body === null ? null : JSON.parse(body) } catch { return null }
}
