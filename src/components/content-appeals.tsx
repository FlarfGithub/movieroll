"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { reportKinds } from "@/lib/report-filters"

type Case = { id: string; entityType: string; content: string; reason: string; status: string; statement: string | null; decision: string | null; createdAt: Date; submittedAt: Date | null; resolvedAt: Date | null }
type AdminCase = Case & { username: string; entityId: string; threadId: string | null; evidenceHash: string }
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const labels: Record<string, string> = { NOTICE: "Review available", OPEN: "Awaiting review", ACCEPTED: "Appeal accepted", REJECTED: "Appeal rejected", SUPERSEDED: "Closed" }

function CaseEvidence({ item }: { item: Case }) {
  return <>
    <div className="flex flex-wrap gap-2 justify-between items-center"><p className="font-bold">{reportKinds[item.entityType as keyof typeof reportKinds] ?? item.entityType}</p><Badge variant="outline">{labels[item.status] ?? item.status}</Badge></div>
    <p className="text-xs text-muted-foreground">Removed {date.format(item.createdAt)}{item.submittedAt && " · Appealed " + date.format(item.submittedAt)}{item.resolvedAt && " · Resolved " + date.format(item.resolvedAt)}</p>
    <p className="text-sm">{item.reason}</p>
    <p className="text-xs font-semibold">Removed content</p><p className="text-sm whitespace-pre-wrap break-words">{item.content}</p>
    {item.statement && <><p className="text-xs font-semibold">Appeal statement</p><p className="text-sm whitespace-pre-wrap break-words">{item.statement}</p></>}
    {item.decision && <><p className="text-xs font-semibold">Review decision</p><p className="text-sm whitespace-pre-wrap break-words">{item.decision}</p></>}
  </>
}

export function MemberContentCases({ items }: { items: Case[] }) {
  return <div className="grid gap-3">{items.length ? items.map(item => <MemberCase key={item.id} item={item} />) : <Card className="p-5 text-muted-foreground">No content moderation decisions.</Card>}</div>
}

function MemberCase({ item }: { item: Case }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    try {
      await fetchJson("/api/content-appeals/" + encodeURIComponent(item.id), jsonPost({ statement: new FormData(event.currentTarget).get("statement") }))
      toast.success("Appeal submitted.")
      router.refresh()
    } catch (error) { toast.error((error as Error).message); router.refresh() }
    finally { setBusy(false) }
  }
  return <Card className="p-4 grid gap-2"><CaseEvidence item={item} />
    {item.status === "NOTICE" && <form className="grid gap-2 mt-2" onSubmit={submit}><Label htmlFor={"statement-" + item.id}>Why should this decision be reviewed?</Label><Textarea name="statement" id={"statement-" + item.id} minLength={10} maxLength={2000} required disabled={busy} /><Button type="submit" size="sm" disabled={busy}>{busy ? "Submitting…" : "Request review"}</Button></form>}
  </Card>
}

export function ContentAppealQueue({ items, resolved }: { items: AdminCase[]; resolved: boolean }) {
  return <div className="grid gap-3">
    <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant={resolved ? "outline" : "default"}><Link href="/admin?tab=content-appeals">Open content appeals</Link></Button><Button asChild size="sm" variant={resolved ? "default" : "outline"}><Link href="/admin?tab=content-appeals&resolved=1">Resolved content appeals</Link></Button></div>
    {items.length ? items.map(item => <AdminContentCase key={item.id} item={item} />) : <Card className="p-5 text-muted-foreground">No {resolved ? "resolved" : "open"} content appeals.</Card>}
  </div>
}

function AdminContentCase({ item }: { item: AdminCase }) {
  const router = useRouter()
  const [choice, setChoice] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || choice === null) return
    setBusy(true)
    try {
      await fetchJson("/api/admin/content-appeals/" + encodeURIComponent(item.id), jsonPost({ accept: choice, decision: new FormData(event.currentTarget).get("decision") }))
      toast.success("Review recorded.")
      setChoice(null)
      router.refresh()
    } catch (error) { toast.error((error as Error).message); router.refresh() }
    finally { setBusy(false) }
  }
  return <Card className="p-4 grid gap-2">
    <p className="font-bold">@{item.username}</p><CaseEvidence item={item} />
    <p className="text-xs break-all text-muted-foreground">Evidence fingerprint: {item.evidenceHash}</p>
    <div className="flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link href={"/admin?" + new URLSearchParams({ tab: "history", q: item.entityId })}>Content audit</Link></Button>{item.threadId && <Button asChild size="sm" variant="outline"><Link href={"/admin?" + new URLSearchParams({ tab: "history", q: item.threadId })}>Parent thread audit</Link></Button>}</div>
    {item.status === "OPEN" && (choice === null ? <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setChoice(true)}>Accept appeal</Button><Button size="sm" variant="outline" onClick={() => setChoice(false)}>Reject appeal</Button></div> : <form className="grid gap-2" onSubmit={submit}>
      <p className="text-sm text-muted-foreground">Acceptance corrects the review record. It does not recreate deleted content or overwrite profile changes.</p>
      <Label htmlFor={"review-" + item.id}>Decision reason (visible to the member)</Label><Textarea name="decision" id={"review-" + item.id} minLength={5} maxLength={500} required disabled={busy} />
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={busy}>{choice ? "Confirm acceptance" : "Confirm rejection"}</Button><Button size="sm" type="button" variant="outline" disabled={busy} onClick={() => setChoice(null)}>Cancel</Button></div>
    </form>)}
  </Card>
}
