import type { Metadata } from "next"
import Link from "next/link"
import { Users, Search } from "lucide-react"
import { ActivityList } from "@/components/activity-list"
import { PostComposer } from "@/components/post-composer"
import { MemberAvatar } from "@/components/member-avatar"
import { pageNumber } from "@/lib/http"
import { EmptyState, PageLinks } from "@/components/page-parts"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { currentUser } from "@/lib/auth"
import { activity } from "@/lib/library"
import { members } from "@/lib/social"

export const metadata: Metadata = { title: "Community" }

export default async function Feed({ searchParams }: PageProps<"/feed">) {
  const user = await currentUser()
  const params = await searchParams
  const following = !!user && params.following === "1"
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 60) : ""
  const page = pageNumber(typeof params.page === "string" ? params.page : null)
  const peoplePage = pageNumber(typeof params.people === "string" ? params.people : null)
  const [timeline, memberPage] = await Promise.all([activity(user?.id, undefined, following, page), members(query, peoplePage, user?.id)])
  const items = timeline.items
  const people = memberPage.items
  const preserve = { ...(following ? { following: "1" } : {}), ...(query ? { q: query } : {}), people: String(peoplePage) }
  const returnTo = following ? "/feed?following=1" : "/feed"
  return (
    <section className="page-view">
      <header className="page-header"><h1>Community</h1><p>Discover what others are watching and find your next favorite film.</p></header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(230px,300px)]">
        <div className="min-w-0">
          <div className="flex flex-wrap gap-2 mb-4"><Button asChild variant={following ? "outline" : "default"}><Link href="/feed">Everyone</Link></Button>{user && <Button asChild variant={following ? "default" : "outline"}><Link href="/feed?following=1">Following</Link></Button>}</div>
          {user && <PostComposer />}
          {items.length > 0 ? <ActivityList items={items} signedIn={!!user} returnTo={returnTo} />
            : <EmptyState icon={Users} title={following ? "Your following feed is quiet" : "It’s quiet here"} description={following ? "Follow a member to see their recent activity." : "Roll or save a title while signed in to start the feed."} href={following ? "/feed" : "/"} action={following ? "Explore community" : "Find a title"} />}
          <PageLinks path="/feed" page={page} hasNext={timeline.hasNext} preserve={preserve} />
        </div>
        <aside className="min-w-0">
          <Card className="p-4 grid gap-3"><h2 className="text-lg font-bold">Find people</h2>
            <form action="/feed" className="flex gap-2">{following && <input type="hidden" name="following" value="1" />}<Input type="search" name="q" defaultValue={query} maxLength={60} placeholder="Search members" aria-label="Search members" /><Button variant="outline" type="submit" size="icon" aria-label="Search"><Search /></Button></form>
            {people.map(person => <Link key={person.username} href={"/profile/" + encodeURIComponent(person.username)} className="flex items-center gap-3 rounded-lg p-2 hover:bg-muted"><MemberAvatar avatar={person.avatar} name={person.name || person.username} /><div className="min-w-0"><p className="truncate font-semibold text-sm">{person.name || person.username}</p><p className="truncate text-xs text-muted-foreground">@{person.username} · {person._count.followers} followers</p></div></Link>)}
            <PageLinks path="/feed" page={peoplePage} hasNext={memberPage.hasNext} param="people" preserve={{ ...preserve, page: String(page) }} />
            {!people.length && <p className="text-sm text-muted-foreground">No members found.</p>}
          </Card>
        </aside>
      </div>
    </section>
  )
}
