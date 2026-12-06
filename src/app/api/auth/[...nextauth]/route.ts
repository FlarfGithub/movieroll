import NextAuth from 'next-auth'
import { NextRequest } from 'next/server'
import { authOptions } from '@/lib/auth'
import { apiError, readBody } from '@/lib/http'

const handler = NextAuth(authOptions)

export { handler as GET }

export async function POST(request: NextRequest, context: RouteContext<"/api/auth/[...nextauth]">) {
  // NextAuth expects form data. Bound it before handing over the reconstructed request.
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded") return apiError("Unsupported request format.", 415)
  const body = await readBody(request)
  if (body === null) return apiError("Invalid or oversized request.", 413)
  const headers = new Headers(request.headers)
  headers.delete("content-length")
  return handler(new NextRequest(request.url, { method: "POST", headers, body }), context)
}
