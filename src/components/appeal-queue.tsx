"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { toast } from "sonner"

type Appeal = { id: string; username: string; banReason: string | null; statement: string; status: string; decision: string | null; createdAt: Date; resolvedAt: Date | null }

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

export function AppealQueue({ items, resolved }: { items: Appeal[]; resolved: boolean }) {
  return <div className="grid gap-3">
    <div className="flex gap-2"><Button asChild size="sm" variant={resolved ? "outline" : "default"}><Link href="/admin?tab=appeals">Open appeals</Link></Button><Button asChild size="sm" variant={resolved ? "default" : "outline"}><Link href="/admin?tab=appeals&resolved=1">Resolved appeals</Link></Button></div>
    {items.length ? items.map(appeal => <AppealCard key={appeal.id} appeal={appeal} />) : <Card className="p-5 text-sm text-muted-foreground">No {resolved ? "resolved" : "open"} appeals.</Card>}
  </div>
}

function AppealCard({ appeal }: { appeal: Appeal }) {
  const router = useRouter()
  const [choice, setChoice] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (choice === null || busy) return
    setBusy(true)
    try {
      await fetchJson("/api/admin/appeals/" + encodeURIComponent(appeal.id), jsonPost({ accept: choice, decision: new FormData(event.currentTarget).get("decision") }))
      toast.success(choice ? "Appeal accepted. Account access restored." : "Appeal rejected.")
      setChoice(null)
      router.refresh()
    } catch (error) {
      toast.error((error as Error).message)
      router.refresh()
    } finally { setBusy(false) }
  }

  return <Card className="p-4 grid gap-3 break-words">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">@{appeal.username}</p><Badge variant="outline">{appeal.status}</Badge></div>
    <p className="text-xs text-muted-foreground">Submitted {date.format(appeal.createdAt)}{appeal.resolvedAt && " · Resolved " + date.format(appeal.resolvedAt)}</p>
    <p className="text-sm">Ban reason: {appeal.banReason ?? "No reason recorded"}</p>
    <p className="text-sm whitespace-pre-wrap">{appeal.statement}</p>
    {appeal.decision && <p className="text-sm whitespace-pre-wrap">Decision: {appeal.decision}</p>}
    {appeal.status === "OPEN" && (choice === null ? <div className="flex flex-wrap gap-2"><Button size="sm" onClick={() => setChoice(true)}>Accept appeal</Button><Button size="sm" variant="outline" onClick={() => setChoice(false)}>Reject appeal</Button></div> : <form className="grid gap-2" onSubmit={submit}>
      <Label htmlFor={"decision-" + appeal.id}>{choice ? "Reason for restoring account access" : "Reason for keeping the ban"}</Label>
      <Textarea id={"decision-" + appeal.id} name="decision" required minLength={5} maxLength={500} />
      <div className="flex flex-wrap gap-2"><Button type="submit" size="sm" disabled={busy}>{choice ? "Confirm restoration" : "Confirm rejection"}</Button><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setChoice(null)}>Cancel</Button></div>
    </form>)}
  </Card>
}
