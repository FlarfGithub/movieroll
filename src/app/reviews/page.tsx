import Link from "next/link"
import { notFound } from "next/navigation"
import { ActivityList } from "@/components/activity-list"
import { PageLinks } from "@/components/page-parts"
import { Button } from "@/components/ui/button"
import { currentUser } from "@/lib/auth"
import { findTitle, titleKeySchema } from "@/lib/catalog"
import { pageNumber } from "@/lib/http"
import { activity } from "@/lib/library"
import { titlePath } from "@/lib/titles"

export default async function Reviews({ searchParams }: PageProps<"/reviews">) {
  const params = await searchParams
  const parsed = titleKeySchema.safeParse({ type: params.type, tmdbId: Number(params.tmdbId) })
  if (!parsed.success) notFound()
  const { type, tmdbId } = parsed.data
  const [title, viewer] = await Promise.all([findTitle(type, tmdbId), currentUser()])
  if (!title) notFound()
  const page = pageNumber(typeof params.page === "string" ? params.page : null)
  const timeline = await activity(viewer?.id, undefined, false, page, { type, id: tmdbId })
  const preserve = { type, tmdbId: String(tmdbId) }
  const path = "/reviews?" + new URLSearchParams(preserve)
  return <section className="page-view">
    <header className="page-header"><h1>{title.title}</h1><p>Community reviews and discussion. Mark this title as watched in your watchlist to write a review.</p></header>
    <div className="flex flex-wrap gap-2 mb-5"><Button asChild variant="outline"><Link href={titlePath(title)}>Title details</Link></Button><Button asChild><Link href="/watchlist?status=watched">Your watched titles</Link></Button></div>
    {timeline.items.length ? <ActivityList items={timeline.items} signedIn={!!viewer} returnTo={path} /> : <p className="text-muted-foreground">No reviews on this page yet.</p>}
    <PageLinks path="/reviews" page={page} hasNext={timeline.hasNext} preserve={preserve} />
  </section>
}
