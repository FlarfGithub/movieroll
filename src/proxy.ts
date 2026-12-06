import { randomBytes } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname.startsWith("/api/")) {
    // NextAuth also verifies its CSRF token; keep the same-origin rule for its POSTs.
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      const expectedOrigin = new URL(process.env.NEXTAUTH_URL ?? request.url).origin
      if (request.headers.get("sec-fetch-site") === "cross-site" || request.headers.get("origin") !== expectedOrigin) {
        const denied = NextResponse.json({ error: "This request must come from MovieRoll." }, { status: 403 })
        denied.headers.set("Cache-Control", "private, no-store")
        return denied
      }
    }
    const response = NextResponse.next()
    if (!/^\/api\/artwork\/[a-f0-9]{64}$/.test(pathname)) response.headers.set("Cache-Control", "private, no-store")
    if (process.env.NEXTAUTH_URL?.startsWith("https://")) response.headers.set("Strict-Transport-Security", "max-age=31536000")
    return response
  }

  const nonce = randomBytes(16).toString("base64")
  const dev = process.env.NODE_ENV === "development"
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https://static.tvmaze.com https://upload.wikimedia.org https://thumb.wikimedia.org https://*.mzstatic.com data:",
    "font-src 'self'",
    "connect-src 'self'" + (dev ? " ws://localhost:* ws://127.0.0.1:*" : ""),
    "object-src 'none'",
    "frame-src 'none'",
    "script-src-attr 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ")
  const headers = new Headers(request.headers)
  headers.set("Content-Security-Policy", policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Content-Security-Policy", policy)
  response.headers.set("Cache-Control", "private, no-store")
  if (process.env.NEXTAUTH_URL?.startsWith("https://")) {
    response.headers.set("Strict-Transport-Security", "max-age=31536000")
  }
  return response
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|cinema-solok.webp|robots.txt).*)"],
}
