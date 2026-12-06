import Link from "next/link"
import { MemberAvatar } from "@/components/member-avatar"
import { PostComposer } from "@/components/post-composer"
import { notFound } from "next/navigation"
import { Bookmark, Film, ShieldCheck } from "lucide-react"
import { ActivityList } from "@/components/activity-list"
import { EmptyState, PageLinks } from "@/components/page-parts"
import { SavedGrid } from "@/components/saved-grid"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { currentUser } from "@/lib/auth"
import { pageNumber } from "@/lib/http"
import { activity, publicProfile, savedTitles } from "@/lib/library"
import { followStatus } from "@/lib/social"
import { ProfileControls } from "@/components/profile-controls"
import { PrivacyControls } from "@/components/privacy-controls"
import { AccountDeletion } from "@/components/account-deletion"
import { prisma } from "@/lib/db"

export default async function Profile({ params, searchParams }: PageProps<"/profile/[username]">) {
  const { username } = await params
  const viewer = await currentUser()
  const profile = await publicProfile(username, viewer?.id)
  if (!profile) notFound()
  const { page: value, tab } = await searchParams
  const activityTab = tab === "activity"
  const page = pageNumber(typeof value === "string" ? value : null)
  const own = viewer?.id === profile.id
  const privateWatchlist = profile.watchlistPrivate && !own
  const [saved, recent, stats, mute] = await Promise.all([
    privateWatchlist || activityTab ? { items: [], hasNext: false } : savedTitles(profile.id, page),
    activityTab ? activity(viewer?.id, profile.id, false, page) : { items: [], hasNext: false },
    followStatus(viewer?.id, profile.id),
    viewer && !own ? prisma.memberRestriction.findUnique({ where: { ownerId_targetId_kind: { ownerId: viewer.id, targetId: profile.id, kind: "MUTE" } } }) : null,
  ])
  const path = "/profile/" + encodeURIComponent(username)

  return (
    <section className="page-view">
      <header className="page-header">
        <MemberAvatar avatar={profile.avatar} name={profile.name || profile.username} className="size-24 text-3xl mb-4" />
        <p className="mb-2 font-mono text-sm text-primary">@{profile.username}</p>
        <h1>{profile.name || profile.username}</h1>
        {profile.isAdmin && <Badge className="mb-2" variant="outline"><ShieldCheck aria-hidden="true" /> Administrator</Badge>}
        <p className="text-sm text-muted-foreground">Member since {profile.createdAt.toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" })} · {profile._count.rolls} rolls · {profile._count.posts} posts</p>
        {profile.bio && <p className="break-words">{profile.bio}</p>}
      </header>
      <ProfileControls id={profile.id} username={profile.username} name={profile.name} bio={profile.bio} avatar={profile.avatar} own={viewer?.id === profile.id} signedIn={!!viewer} stats={stats} />
      {viewer && <PrivacyControls username={profile.username} own={own} watchlistPrivate={profile.watchlistPrivate} muted={!!mute} />}
      {own && !profile.isAdmin && <AccountDeletion />}
      {own && <Button asChild variant="outline" className="mb-4"><Link href="/moderation"><ShieldCheck /> My moderation decisions</Link></Button>}
      <nav className="flex gap-2 mb-4" aria-label="Profile sections">
        <Button asChild variant={activityTab ? "outline" : "default"}><Link href={path}><Bookmark /> Watchlist{privateWatchlist ? " (private)" : " (" + profile._count.watchlist + ")"}</Link></Button>
        <Button asChild variant={activityTab ? "default" : "outline"}><Link href={path + "?tab=activity"}><Film /> Activity</Link></Button>
      </nav>
      {!activityTab ? <div className="mt-3">
          {privateWatchlist ? <p className="text-muted-foreground">This watchlist is private.</p> : saved.items.length ? <SavedGrid items={saved.items} editable={viewer?.id === profile.id} /> : page === 1
            ? <EmptyState icon={Bookmark} title="No saved titles yet" description="Titles saved by this member will appear here." href="/" action="Browse the archive" />
            : <p className="text-muted-foreground">There are no more titles on this page.</p>}
          <PageLinks path={path} page={page} hasNext={saved.hasNext} />
        </div> : <div className="mt-3">
          {viewer?.id === profile.id && <PostComposer />}
          {recent.items.length > 0 ? <ActivityList items={recent.items} signedIn={!!viewer} returnTo={path + "?tab=activity"} />
            : <EmptyState icon={Film} title="No activity yet" description="This member’s recent rolls and saves will appear here." href="/" action="Discover a title" />}
          <PageLinks path={path} page={page} hasNext={recent.hasNext} preserve={{ tab: "activity" }} />
        </div>}
    </section>
  )
}
