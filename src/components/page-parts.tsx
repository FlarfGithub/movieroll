import Link from "next/link"
import { ArrowLeft, ArrowRight, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export function EmptyState({ icon: Icon, title, description, href, action }: {
  icon: LucideIcon; title: string; description: string; href: string; action: string
}) {
  return (
    <Card className="empty-card">
      <Icon className="empty-icon" aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      <Button asChild><Link href={href}>{action} <ArrowRight /></Link></Button>
    </Card>
  )
}

export function PageLinks({ path, page, hasNext, query, param = "page", preserve = {} }: { path: string; page: number; hasNext: boolean; query?: string; param?: string; preserve?: Record<string, string> }) {
  if (page === 1 && !hasNext) return null
  const href = (target: number) => path + "?" + new URLSearchParams({ ...preserve, [param]: String(target), ...(query ? { q: query } : {}) })
  return (
    <nav className="pagination-bar" aria-label="Pagination">
      {page > 1 ? <Button asChild variant="outline"><Link href={href(page - 1)}><ArrowLeft /> Previous</Link></Button> : <span />}
      <span className="text-sm text-muted-foreground">Page {page}</span>
      {hasNext ? <Button asChild variant="outline"><Link href={href(page + 1)}>Next <ArrowRight /></Link></Button> : <span />}
    </nav>
  )
}
