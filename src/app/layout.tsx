import type { Metadata } from "next"
import { connection } from "next/server"
import "@fontsource-variable/bricolage-grotesque"
import "@fontsource/manrope/latin-400.css"
import "@fontsource/manrope/latin-500.css"
import "@fontsource/manrope/latin-600.css"
import "@fontsource/manrope/latin-700.css"
import "@fontsource/space-mono/latin-400.css"
import "./globals.css"
import { AppShell } from "@/components/app-shell"
import { Toaster } from "@/components/ui/sonner"
import SessionProvider from "@/components/providers/session-provider"

export const metadata: Metadata = {
  title: { default: "MovieRoll — Movie and TV roulette", template: "%s · MovieRoll" },
  description: "Spin a live movie and TV reel, save your picks, and see what the community is discovering.",
  authors: [{ name: "Stan Eric Andrei (Flarf)" }],
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await connection()

  return (
    <html lang="en" className="dark">
      <body>
        <SessionProvider>
          <AppShell>{children}</AppShell>
          <Toaster theme="dark" position="bottom-right" />
        </SessionProvider>
      </body>
    </html>
  )
}
