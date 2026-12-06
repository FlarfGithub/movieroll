import type { Metadata } from "next"
import { Shield } from "lucide-react"
import { AdminPanel } from "@/components/admin-panel"
import { EmptyState, PageLinks } from "@/components/page-parts"
import { currentUser } from "@/lib/auth"
import { pageNumber } from "@/lib/http"
import { listUsers, moderationHistory } from "@/lib/moderation"
import { reportQueue } from "@/lib/social"
import { listAppeals } from "@/lib/appeals"
import { listContentAppeals } from "@/lib/content-cases"
import { reportFilters } from "@/lib/report-filters"
import { prisma } from "@/lib/db"

export const metadata: Metadata = { title: "Moderation" }

export default async function Admin({ searchParams }: PageProps<"/admin">) {
  const user = await currentUser()
  if (!user?.isAdmin) {
    return <section className="page-view">
      <header className="page-header"><h1>Moderation</h1></header>
      <EmptyState icon={Shield} title="Administrator access required" description="This area is for MovieRoll moderators."
        href={user ? "/" : "/auth/signin?callbackUrl=%2Fadmin"} action={user ? "Back to discovery" : "Sign in"} />
    </section>
  }

  const query = await searchParams
  const page = pageNumber(typeof query.page === "string" ? query.page : null)
  const term = typeof query.q === "string" ? query.q.trim().slice(0, 100) : ""
  const section = query.tab === "reports" || query.tab === "history" || query.tab === "catalog" || query.tab === "appeals" || query.tab === "content-appeals" ? query.tab : "accounts"
  const resolved = (section === "appeals" || section === "content-appeals") && query.resolved === "1"
  const filters = reportFilters(query)
  // Only serialize the active tab's records. Other tabs only need badge counts.
  const [accounts, history, queue, appeals, openReports, contentAppeals] = await Promise.all([
    section === "accounts" ? listUsers(page, term) : { users: [], hasNext: false },
    section === "history" ? moderationHistory(page, 26, term) : [],
    section === "reports" ? reportQueue(page, filters) : { reports: [], total: 0, hasNext: false },
    section === "appeals" ? listAppeals(page, resolved) : prisma.banAppeal.count({ where: { status: "OPEN" } }).then(openCount => ({ items: [], openCount, hasNext: false })),
    prisma.report.count({ where: { status: "OPEN" } }),
    section === "content-appeals" ? listContentAppeals(page, resolved) : prisma.contentCase.count({ where: { status: "OPEN" } }).then(openCount => ({ items: [], openCount, hasNext: false })),
  ])
  const hasNext = section === "content-appeals" ? contentAppeals.hasNext : section === "appeals" ? appeals.hasNext : section === "reports" ? queue.hasNext : section === "history" ? history.length > 25 : accounts.hasNext

  return (
    <section className="page-view">
      <header className="page-header"><h1>Moderation</h1><p>Manage account access and review recent moderation decisions.</p></header>
      <AdminPanel users={accounts.users} history={history.slice(0,25)} query={term} queue={{ ...queue, filters, openCount: openReports }} section={section} appeals={appeals} contentAppeals={contentAppeals} resolved={resolved}>
        <PageLinks path="/admin" page={page} hasNext={hasNext} query={term} preserve={section === "reports" ? { tab: section, status: filters.status, kind: filters.kind, order: filters.order } : resolved ? { tab: section, resolved: "1" } : { tab: section }} />
      </AdminPanel>
    </section>
  )
}
