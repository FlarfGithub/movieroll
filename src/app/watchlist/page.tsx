import type { Metadata } from "next"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Bookmark } from "lucide-react"
import { EmptyState, PageLinks } from "@/components/page-parts"
import { SavedGrid } from "@/components/saved-grid"
import { currentUser } from "@/lib/auth"
import { pageNumber } from "@/lib/http"
import { savedTitles } from "@/lib/library"

export const metadata: Metadata = { title: "Watchlist" }

export default async function Watchlist({ searchParams }: PageProps<"/watchlist">) {
  const user = await currentUser()
  const { page: value, status } = await searchParams
  const watched = status === "watched" ? true : status === "unwatched" ? false : undefined
  const page = pageNumber(typeof value === "string" ? value : null)
  const saved = user ? await savedTitles(user.id, page, watched) : null

  return (
    <section className="page-view">
      <header className="page-header"><h1>Your watchlist</h1><p>Keep the movies and series you want to come back to.</p></header>
      {!saved ? <EmptyState icon={Bookmark} title="Sign in to start saving" description="Your watchlist follows you across sessions and appears on your public profile."
        href="/auth/signin?callbackUrl=%2Fwatchlist" action="Sign in" /> : (
        <>
          <nav className="flex flex-wrap gap-2 mb-4" aria-label="Watch status">{[["All", ""], ["Watched", "watched"], ["To watch", "unwatched"]].map(([label, key]) => <Button key={label} asChild variant={(status ?? "") === key ? "default" : "outline"}><Link href={"/watchlist" + (key ? "?status=" + key : "")}>{label}</Link></Button>)}</nav>
          {saved.items.length ? <SavedGrid items={saved.items} editable /> : page === 1
            ? <EmptyState icon={Bookmark} title="Your watchlist is empty" description="Save a title from the archive or from your next roll." href="/" action="Discover a title" />
            : <p className="text-muted-foreground">There are no more titles on this page.</p>}
          <PageLinks path="/watchlist" page={page} hasNext={saved.hasNext} preserve={typeof status === "string" ? { status } : {}} />
        </>
      )}
    </section>
  )
}
