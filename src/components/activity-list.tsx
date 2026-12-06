"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { Heart, Flag, Trash2, MessageCircle, Pencil } from "lucide-react"
import { useRouter } from "next/navigation"
import { titlePath } from "@/lib/titles"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card } from "@/components/ui/card"
import { TitlePoster } from "@/components/title-poster"
import { TitleSynopsis } from "@/components/title-synopsis"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { MemberAvatar } from "@/components/member-avatar"
import { PostComposer } from "@/components/post-composer"
import { cn } from "@/lib/utils"
import type { TitleType } from "@/lib/titles"

type Activity = {
  id: string; type: "roll" | "watchlist" | "post"; avatar?: string | null; body?: string; spoiler?: boolean; replyCount?: number; editedAt?: Date | null; username: string; userName: string | null; title: string
  posterPath: string | null; overview?: string | null; year: number | null; rating: number | null; tmdbId: number | null; own: boolean; contentType: TitleType; likeCount: number; isLiked: boolean; createdAt: Date
}

const formatter = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })

export function ActivityList({ items, signedIn, returnTo }: { items: Activity[]; signedIn: boolean; returnTo: string }) {
  return <div className="activity-list">{items.map((item) => <ActivityRow key={item.type + "-" + item.id} item={item} signedIn={signedIn} returnTo={returnTo} />)}</div>
}

function ActivityRow({ item, signedIn, returnTo }: { item: Activity; signedIn: boolean; returnTo: string }) {
  const [result, setResult] = useState<{ liked: boolean; likeCount: number }>()
  const liked = result?.liked ?? item.isLiked
  const count = result?.likeCount ?? item.likeCount
  const [pending, setPending] = useState(false)
  const [reported, setReported] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [dialog, setDialog] = useState<"report" | "remove" | null>(null)
  const router = useRouter()
  const [revealed, setRevealed] = useState(false)
  const [thread, setThread] = useState(false)
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(item.body ?? "")
  const [spoiler, setSpoiler] = useState(!!item.spoiler)
  async function editPost(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    try { await fetchJson("/api/posts/" + item.id, { ...jsonPost({ body, spoiler }), method: "PATCH" }); setEditing(false); router.refresh() }
    catch (error) { toast.error((error as Error).message) } finally { setPending(false) }
  }

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim()
    if (!reason) return
    if (reason.length < 5 || reason.length > 280) { toast.error("Use 5–280 characters."); return }
    setPending(true)
    try { await fetchJson("/api/reports", jsonPost({ kind: item.type, id: item.id, reason })); setReported(true); setDialog(null); toast.success("Report sent to moderators.") }
    catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }
  async function remove() {
    setPending(true)
    try { await fetchJson("/api/" + (item.type === "roll" ? "rolls" : item.type === "post" ? "posts" : "watchlist") + "/" + encodeURIComponent(item.id), { method: "DELETE" }); setRemoved(true); setDialog(null); router.refresh(); toast.success("Activity removed.") }
    catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }

  async function like() {
    setPending(true)
    try {
      const endpoint = item.type === "roll" ? "rolls" : item.type === "post" ? "posts" : "watchlist"
      setResult(await fetchJson("/api/" + endpoint + "/" + encodeURIComponent(item.id) + "/like", jsonPost({ liked: !liked })))
    } catch (failure) {
      toast.error((failure as Error).message)
    } finally {
      setPending(false)
    }
  }

  if (removed) return null
  return (
    <Card className="activity-card">
      <div className="activity-media">
        {item.type === "post" ? <MemberAvatar avatar={item.avatar} name={item.userName || item.username} /> : <TitlePoster path={item.posterPath} type={item.contentType} title={item.title} year={item.year} titleId={item.tmdbId} small />}
        <div className="min-w-0">
          <p className="text-xs wrap-break-word text-muted-foreground">
            <Link href={"/profile/" + encodeURIComponent(item.username)} className="font-bold text-foreground hover:text-primary">{item.userName || "@" + item.username}</Link>{" "}
            {item.type === "roll" ? "rolled" : item.type === "post" ? item.tmdbId ? "reviewed" : "posted" : "saved"}
          </p>
          {(item.type !== "post" || item.tmdbId) && <p className="mt-1 wrap-break-word font-bold">{item.tmdbId ? <Link className="hover:text-primary" href={titlePath({ type: item.contentType, tmdbId: item.tmdbId })}>{item.title}</Link> : item.title} {item.year && <span className="text-sm font-normal text-muted-foreground">({item.year})</span>}</p>}
          {item.rating !== null && <span className="mr-2 text-xs text-primary">★ {item.rating.toFixed(1)}/10</span>}
          <time className="text-xs text-muted-foreground" dateTime={item.createdAt.toISOString()}>{formatter.format(item.createdAt)}</time>
          {item.type === "post" ? <>
            {item.editedAt && <span className="ml-2 text-xs text-muted-foreground">Edited</span>}
            {editing ? <form onSubmit={editPost} className="grid gap-2 mt-2"><Textarea value={body} onChange={event => setBody(event.target.value)} maxLength={2000} required /><label className="text-xs"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} /> Contains spoilers</label><div className="flex gap-2"><Button disabled={pending} size="sm">Save</Button><Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>Cancel</Button></div></form> : item.spoiler && !revealed ? <Button variant="outline" size="sm" className="mt-2" onClick={() => setRevealed(true)}>Reveal spoilers</Button> : <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.body}</p>}
          </> : <TitleSynopsis type={item.contentType} id={item.tmdbId} title={item.title} year={item.year} overview={item.overview} />}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
      {signedIn ? (
        <Button className="shrink-0" variant="outline" aria-pressed={liked} aria-label={(liked ? "Unlike " : "Like ") + item.title} disabled={pending} onClick={() => void like()}>
          <Heart className={cn(liked && "fill-primary text-primary")} /> {count}
        </Button>
      ) : (
        <Button asChild variant="outline" className="shrink-0"><Link aria-label={"Sign in to like " + item.title} href={"/auth/signin?callbackUrl=" + encodeURIComponent(returnTo)}><Heart /> {count}</Link></Button>
      )}
      {item.type === "post" && <Button variant="ghost" size="sm" aria-label={thread ? "Hide replies" : "Show replies"} aria-expanded={thread} onClick={() => setThread(!thread)}><MessageCircle /> {item.replyCount ?? 0}</Button>}
      {signedIn && item.type === "post" && item.own && <Button variant="ghost" size="icon" aria-label="Edit post" disabled={pending} onClick={() => { setBody(item.body ?? ""); setSpoiler(!!item.spoiler); setEditing(!editing) }}><Pencil /></Button>}
      {signedIn && (item.own ? <Button variant="ghost" size="icon" aria-label="Remove activity" disabled={pending} onClick={() => setDialog("remove")}><Trash2 /></Button> : <Button variant="ghost" size="icon" aria-label={reported ? "Reported" : "Report activity"} disabled={pending || reported} onClick={() => setDialog("report")}><Flag /></Button>)}
      </div>
      {thread && <PostThread id={item.id} signedIn={signedIn} />}
      <Dialog open={dialog !== null} onOpenChange={open => { if (!open && !pending) setDialog(null) }}>
        <DialogContent>
          <DialogTitle>{dialog === "report" ? "Report activity" : "Remove activity"}</DialogTitle>
          <DialogDescription>{dialog === "report" ? "A moderator will review your report. Your report is not shown in the public feed." : "Remove this entry and its likes from your profile and the community."}</DialogDescription>
          {dialog === "report" ? <form className="grid gap-3" onSubmit={report}><Label htmlFor={"reason-" + item.id}>Reason</Label><Textarea name="reason" id={"reason-" + item.id} minLength={5} maxLength={280} required placeholder="Tell us what happened" /><DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => setDialog(null)}>Cancel</Button><Button disabled={pending} type="submit">Send report</Button></DialogFooter></form> : <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => setDialog(null)}>Cancel</Button><Button variant="destructive" disabled={pending} onClick={() => void remove()}>Remove</Button></DialogFooter>}
        </DialogContent>
      </Dialog>
    </Card>
  )
}

type Reply = { id: string; body: string; spoiler: boolean; own: boolean; likeCount: number; isLiked: boolean; editedAt: string | null; user: { username: string; name: string | null; avatar: string | null } }
function PostThread({ id, signedIn }: { id: string; signedIn: boolean }) {
  const router = useRouter()
  const [rows, setRows] = useState<Reply[]>([])
  const [page, setPage] = useState(1)
  const [next, setNext] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [dialog, setDialog] = useState<{ reply: Reply; action: "report" | "remove" } | null>(null)
  const [reported, setReported] = useState<string[]>([])
  const [reason, setReason] = useState("")
  function choose(reply: Reply, action: "report" | "remove") {
    setReason("")
    setDialog({ reply, action })
  }
  async function load(target = 1) {
    setBusy(true)
    try {
      const read = (number: number) => fetchJson<{ items: Reply[]; hasNext: boolean }>("/api/posts/" + id + "?page=" + number)
      let result = await read(target)
      // A deletion on the last page can leave it empty. Return to the preceding page.
      if (target > 1 && !result.items.length) { target--; result = await read(target) }
      setRows(result.items); setPage(target); setNext(result.hasNext); setLoaded(true)
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  async function remove(reply: Reply) {
    setBusy(true)
    try { await fetchJson("/api/posts/" + reply.id, { method: "DELETE" }); setDialog(null); await load(page); router.refresh(); toast.success("Reply removed.") }
    catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || dialog.action !== "report" || busy) return
    const text = reason.trim()
    if (text.length < 5 || text.length > 280) { toast.error("Use 5–280 characters."); return }
    const reply = dialog.reply
    setBusy(true)
    try { await fetchJson("/api/reports", jsonPost({ kind: "post", id: reply.id, reason: text })); setReported(current => [...current, reply.id]); setDialog(null); toast.success("Reply reported.") }
    catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  async function like(reply: Reply) {
    setBusy(true)
    try {
      const state = await fetchJson<{ liked: boolean; likeCount: number }>("/api/posts/" + reply.id + "/like", jsonPost({ liked: !reply.isLiked }))
      setRows(current => current.map(row => row.id === reply.id ? { ...row, isLiked: state.liked, likeCount: state.likeCount } : row))
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  async function edit(event: FormEvent<HTMLFormElement>, reply: Reply) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      await fetchJson("/api/posts/" + reply.id, { ...jsonPost({ body: form.get("body"), spoiler: form.has("spoiler") }), method: "PATCH" })
      setEditing(null); await load(page)
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  return <div className="col-span-full w-full border-t pt-3 space-y-3">
    {signedIn && <PostComposer parentId={id} onDone={() => void load(1)} />}
    {!loaded && <Button variant="outline" disabled={busy} onClick={() => void load()}>Load replies</Button>}
    {loaded && !rows.length && <p className="text-sm text-muted-foreground">No replies yet.</p>}
    {rows.map(reply => <div key={reply.id} className="flex gap-2 rounded-lg bg-muted/40 p-3">
      <MemberAvatar avatar={reply.user.avatar} name={reply.user.name || reply.user.username} />
      <div className="min-w-0 flex-1"><Link className="text-sm font-bold" href={"/profile/" + encodeURIComponent(reply.user.username)}>{reply.user.name || reply.user.username}</Link>{reply.editedAt && <span className="ml-2 text-xs text-muted-foreground">Edited</span>}
        {editing === reply.id ? <form className="mt-2 grid gap-2" onSubmit={event => void edit(event, reply)}><Textarea name="body" aria-label="Edit reply" defaultValue={reply.body} required maxLength={2000} /><label className="text-xs"><input name="spoiler" type="checkbox" defaultChecked={reply.spoiler} /> Contains spoilers</label><div className="flex gap-2"><Button size="sm" disabled={busy}>Save reply</Button><Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button></div></form> : reply.spoiler ? <details><summary className="text-xs cursor-pointer text-primary">Reveal spoilers</summary><p className="whitespace-pre-wrap break-words text-sm">{reply.body}</p></details> : <p className="whitespace-pre-wrap break-words text-sm">{reply.body}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-1">{signedIn ? <Button variant="ghost" size="sm" disabled={busy} aria-pressed={reply.isLiked} aria-label={reply.isLiked ? "Unlike reply" : "Like reply"} onClick={() => void like(reply)}><Heart className={cn(reply.isLiked && "fill-primary text-primary")} />{reply.likeCount}</Button> : <span className="text-xs text-muted-foreground">{reply.likeCount} likes</span>}{signedIn && reply.own && <Button size="icon" variant="ghost" aria-label="Edit reply" disabled={busy} onClick={() => setEditing(reply.id)}><Pencil /></Button>}{signedIn && <Button variant="ghost" size="icon" disabled={busy || reported.includes(reply.id)} aria-label={reply.own ? "Delete reply" : reported.includes(reply.id) ? "Reply reported" : "Report reply"} onClick={() => choose(reply, reply.own ? "remove" : "report")}>{reply.own ? <Trash2 /> : <Flag />}</Button>}</div>
      </div>
    </div>)}
    {loaded && (page > 1 || next) && <nav aria-label="Reply pagination" className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={busy || page === 1} onClick={() => void load(page-1)}>Previous</Button><span className="text-xs text-muted-foreground">Page {page}</span><Button variant="outline" size="sm" disabled={busy || !next} onClick={() => void load(page+1)}>Next</Button></nav>}
    <Dialog open={dialog !== null} onOpenChange={open => { if (!open && !busy) setDialog(null) }}>
      <DialogContent>
        <DialogTitle>{dialog?.action === "report" ? "Report reply" : "Delete reply?"}</DialogTitle>
        <DialogDescription>{dialog?.action === "report" ? "Moderators will review this reply. Your report stays private." : "This permanently removes your reply and its likes."}</DialogDescription>
        {dialog?.action === "report" ? <form className="grid gap-3" onSubmit={report}><Label htmlFor={"reply-reason-" + id}>Reason</Label><Textarea id={"reply-reason-" + id} value={reason} onChange={event => setReason(event.target.value)} minLength={5} maxLength={280} required disabled={busy} /><DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" disabled={busy || reason.trim().length < 5}>Send report</Button></DialogFooter></form> : <DialogFooter><Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => { if (dialog) void remove(dialog.reply) }}>Delete reply</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  </div>
}
