"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { fetchJson, jsonPost } from "@/lib/client-api"
import Link from "next/link"
import { MemberAvatar } from "@/components/member-avatar"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { reportKinds, reportStatuses, type ReportFilters } from "@/lib/report-filters"
type Report = { id: string; targetKind: string; targetTitle: string; currentContent: string | null; evidenceVersion: string; targetUsername: string; reason: string; status: string; createdAt: Date; resolvedAt: Date | null; reporter: { username: string } | null }
const profileLabels: Record<string, string> = { "profile-name": "Display name", "profile-bio": "Bio", "profile-avatar": "Profile picture", "profile-username": "Username" }
function Evidence({ kind, content }: { kind: string; content: string }) {
  return kind === "profile-avatar" ? <MemberAvatar avatar={content} name="Reported profile picture" className="size-24 rounded-md" /> : <p className="text-sm whitespace-pre-wrap break-words">{content}</p>
}
const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })

export function ReportQueue({ reports, total, filters, openCount }: { reports: Report[]; total: number; filters: ReportFilters; openCount: number }) {
  const router = useRouter()
  const [pending, setPending] = useState("")
  const [selected, setSelected] = useState<{ report: Report; action: "dismiss" | "remove" } | null>(null)
  const [note, setNote] = useState("")
  function choose(report: Report, action: "dismiss" | "remove") { setNote(""); setSelected({ report, action }) }
  async function resolve(id: string, action: "dismiss" | "remove") {
    setPending(id)
    try { await fetchJson("/api/admin/reports/" + encodeURIComponent(id), jsonPost({ action, note, version: selected?.report.evidenceVersion })); setSelected(null); router.refresh(); toast.success("Report resolved.") }
    catch (error) { setSelected(null); router.refresh(); toast.error((error as Error).message) }
    finally { setPending("") }
  }
  return <div className="grid gap-3">
    <Card className="p-4">
      <form className="grid gap-3" key={JSON.stringify(filters)} onSubmit={event => {
        event.preventDefault()
        const values = new FormData(event.currentTarget)
        router.push("/admin?" + new URLSearchParams({ tab: "reports", q: String(values.get("q") ?? "").trim(), status: String(values.get("status")), kind: String(values.get("kind")), order: String(values.get("order")) }))
      }}>
        <div className="grid gap-2"><Label htmlFor="report-search">Search reports</Label><Input id="report-search" name="q" type="search" defaultValue={filters.q} maxLength={100} placeholder="Username, reason, content or report ID" /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-2"><Label htmlFor="report-status">Status</Label><select id="report-status" name="status" defaultValue={filters.status} className="h-9 w-full rounded-md border bg-background px-2 text-sm">{Object.entries(reportStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div className="grid gap-2"><Label htmlFor="report-kind">Content type</Label><select id="report-kind" name="kind" defaultValue={filters.kind} className="h-9 w-full rounded-md border bg-background px-2 text-sm"><option value="all">All types</option>{Object.entries(reportKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
          <div className="grid gap-2"><Label htmlFor="report-order">Submitted date</Label><select id="report-order" name="order" defaultValue={filters.order} className="h-9 w-full rounded-md border bg-background px-2 text-sm"><option value="oldest">Oldest first</option><option value="newest">Newest first</option></select></div>
        </div>
        <div className="flex flex-wrap gap-2"><Button type="submit" size="sm">Apply filters</Button><Button asChild size="sm" variant="outline"><Link href="/admin?tab=reports">Reset filters</Link></Button></div>
      </form>
    </Card>
    <p className="text-sm text-muted-foreground">{`${total} matching ${total === 1 ? "report" : "reports"} · ${openCount} open overall${total > 50 ? " · Up to 50 per page" : ""}`}</p>
    {reports.map(report => <Card key={report.id} className="p-4 grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold break-words">@{report.targetUsername}</p><Badge variant="outline">{reportStatuses[report.status as keyof typeof reportStatuses] ?? report.status}</Badge></div>
      <p className="text-xs text-muted-foreground">{profileLabels[report.targetKind] ?? report.targetKind} · Reported by {report.reporter ? "@" + report.reporter.username : "deleted account"} · {date.format(report.createdAt)} UTC</p>
      {report.resolvedAt && <p className="text-xs text-muted-foreground">Resolved {date.format(report.resolvedAt)} UTC</p>}
      <p className="text-xs font-semibold">Reported content</p><Evidence kind={report.targetKind} content={report.targetTitle} />
      {report.status === "OPEN" && (report.currentContent === null ? <p className="text-sm text-muted-foreground">Content no longer exists.</p> : report.currentContent !== report.targetTitle ? <div className="rounded border p-3"><p className="text-xs font-semibold">Current content (changed since report)</p><Evidence kind={report.targetKind} content={report.currentContent} /></div> : null)}
      <p className="text-xs font-semibold">Report reason</p><p className="text-sm break-words">{report.reason}</p>
      <div className="flex flex-wrap gap-2">
        {report.status === "OPEN" ? <><Button variant="outline" size="sm" disabled={!!pending} onClick={() => choose(report, "dismiss")}>Dismiss</Button>{report.targetKind !== "profile-username" && <Button variant="destructive" size="sm" disabled={!!pending} onClick={() => choose(report, "remove")}>{profileLabels[report.targetKind] ? "Clear " + profileLabels[report.targetKind].toLowerCase() : "Remove activity"}</Button>}<Button asChild size="sm" variant="outline"><Link href={"/admin?" + new URLSearchParams({ q: report.targetUsername })}>Search accounts</Link></Button></> : null}
        <Button asChild size="sm" variant="outline"><Link href={"/admin?" + new URLSearchParams({ tab: "history", q: report.id })}>View audit history</Link></Button>
      </div>
    </Card>)}
    {!reports.length && <Card className="p-5 text-muted-foreground">No reports match these filters.</Card>}
    <AlertDialog open={!!selected} onOpenChange={open => { if (!open && !pending) setSelected(null) }}><AlertDialogContent><AlertDialogTitle>{selected?.action === "remove" ? "Remove reported content?" : "Dismiss report?"}</AlertDialogTitle><AlertDialogDescription>@{selected?.report.targetUsername}: {selected?.action === "remove" ? selected.report.targetKind.startsWith("profile-") ? "This clears the current profile field and resolves related reports. The account stays active." : "This removes the activity, associated likes and any replies, and resolves related reports." : "This closes the report and keeps the content available."}</AlertDialogDescription><div className="grid gap-2"><Label htmlFor="decision-note">Moderator decision note (optional)</Label><Textarea id="decision-note" value={note} onChange={event => setNote(event.target.value)} maxLength={500} disabled={!!pending} /></div><AlertDialogFooter><AlertDialogCancel disabled={!!pending}>Cancel</AlertDialogCancel><Button variant={selected?.action === "remove" ? "destructive" : "default"} disabled={!!pending} onClick={() => { if (selected) void resolve(selected.report.id, selected.action) }}>{pending ? "Working…" : selected?.action === "remove" ? "Remove content" : "Dismiss report"}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>
}
