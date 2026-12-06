import { getServerSession, type NextAuthOptions } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { z } from "zod"
import { prisma } from "./db"
import { BusyError, checkPassword, hashPassword, takeAttempt } from "./credentials"
import { verificationRequired } from "./account-email"

const emailSchema = z.string().trim().max(254).email()
const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) })

export const registerSchema = z.object({
  username: z.string().trim().min(3).max(20).regex(/^[A-Za-z0-9_]+$/, "Use letters, numbers, and underscores for your username."),
  email: emailSchema,
  password: z.string().min(15, "Use at least 15 characters for your password.").max(128),
  name: z.string().trim().max(60).optional(),
}).strict()

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const input = loginSchema.safeParse(credentials)
        if (!input.success) return null
        const { email, password } = input.data
        const normalized = email.toLowerCase()
        if (!takeAttempt("login:all", 60, 60_000) || !takeAttempt("login:" + normalized, 8, 15 * 60_000)) return null

        const user = await prisma.user.findUnique({ where: { email: normalized } })
          ?? (normalized !== email ? await prisma.user.findUnique({ where: { email } }) : null)
        const active = user?.isActive && !user.isBanned
        try {
          if (!(await checkPassword(password, active ? user.password : undefined)) || !user || !active) return null
          if (verificationRequired() && !user.emailVerified) return null
          if (user.password.startsWith("$2") && Buffer.byteLength(password) <= 72) {
            await prisma.user.updateMany({
              where: { id: user.id, password: user.password },
              data: { password: await hashPassword(password) },
            })
          }
          return { id: user.id, name: user.name, email: user.email, sessionVersion: user.sessionVersion }
        } catch (error) {
          if (error instanceof BusyError) return null
          throw error
        }
      },
    }),
  ],
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: process.env.NEXTAUTH_URL?.startsWith("https://"),
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/auth/signin" },
  callbacks: {
    redirect({ url, baseUrl }) {
      // Resolve before comparing origins; a path starting with // is not a local redirect.
      try {
        const base = new URL(process.env.NEXTAUTH_URL ?? baseUrl)
        const target = new URL(url, base)
        return target.origin === base.origin && !target.username && !target.password ? target.href : base.origin
      } catch { return baseUrl }
    },
    jwt({ token, user }) {
      if (user) token.sessionVersion = user.sessionVersion
      return token
    },
    async session({ session, token }) {
      // Re-read privileges on every session check so a banned account cannot reuse its cookie.
      const user = token.sub ? await prisma.user.findFirst({
        where: { id: token.sub, isActive: true, isBanned: false, sessionVersion: typeof token.sessionVersion === "number" ? token.sessionVersion : 0, ...(verificationRequired() ? { emailVerified: { not: null } } : {}) },
        select: { id: true, name: true, username: true, email: true, isAdmin: true, avatar: true },
      }) : null
      return { ...session, user: user ?? undefined }
    },
  },
}

export async function currentUser() {
  return (await getServerSession(authOptions))?.user
}

declare module "next-auth" {
  interface User { sessionVersion?: number }
  interface Session {
    user?: { id: string; name: string | null; username: string; email: string; isAdmin: boolean; avatar: string | null }
  }
}
