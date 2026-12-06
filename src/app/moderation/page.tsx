import type { Metadata } from "next"
import { Shield } from "lucide-react"
import { currentUser } from "@/lib/auth"
import { listMemberCases } from "@/lib/content-cases"
import { pageNumber } from "@/lib/http"
import { EmptyState, PageLinks } from "@/components/page-parts"
import { MemberContentCases } from "@/components/content-appeals"

export const metadata: Metadata = { title: "My moderation decisions", robots: { index: false, follow: false } }

export default async function MemberModeration({ searchParams }: PageProps<"/moderation">) {
  const user = await currentUser()
  if (!user) return <section className="page-view"><EmptyState icon={Shield} title="Sign in required" description="Your moderation decisions are private." href="/auth/signin?callbackUrl=%2Fmoderation" action="Sign in" /></section>
  const query = await searchParams
  const page = pageNumber(typeof query.page === "string" ? query.page : null)
  const { items, hasNext } = await listMemberCases(user.id, page)
  return <section className="page-view">
    <header className="page-header"><h1>My moderation decisions</h1><p>Review removed activity or cleared profile fields and request a review once per decision. Accepted appeals do not automatically restore permanently deleted content.</p></header>
    <MemberContentCases items={items} /><PageLinks path="/moderation" page={page} hasNext={hasNext} />
  </section>
}
