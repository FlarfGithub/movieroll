"use client"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"

export function PostComposer({ watchlistId, title, parentId, onDone }: { watchlistId?: string; title?: string; parentId?: string; onDone?: () => void }) {
  const router = useRouter()
  const [body, setBody] = useState("")
  const [busy, setBusy] = useState(false)
  const [rating, setRating] = useState("")
  const [spoiler, setSpoiler] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await fetchJson("/api/posts", jsonPost({ body, watchlistId, parentId, spoiler, ...(rating ? { rating: Number(rating) } : {}) }))
      setBody(""); setRating(""); setSpoiler(false); onDone?.(); router.refresh(); toast.success(parentId ? "Reply posted." : "Posted to the community.")
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  return <Card className="mb-4 p-4"><form onSubmit={submit} className="grid gap-3">
    <label className="font-semibold" htmlFor={"post-" + (watchlistId ?? parentId ?? "community")}>{title ? "Your thoughts on " + title : parentId ? "Write a reply" : "What are you watching?"}</label>
    <Textarea id={"post-" + (watchlistId ?? parentId ?? "community")} placeholder={title ? "Review the film or share your reaction…" : "Share a thought, recommendation or rant…"} value={body} onChange={event => setBody(event.target.value)} maxLength={2000} required rows={3} />
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      {watchlistId && <label className="flex items-center gap-2">Your rating <select className="rounded border bg-background p-2" value={rating} onChange={event => setRating(event.target.value)}><option value="">No rating</option>{Array.from({ length: 10 }, (_, i) => <option key={i+1} value={i+1}>{i+1}/10</option>)}</select></label>}
      <label className="flex items-center gap-1"><input type="checkbox" checked={spoiler} onChange={event => setSpoiler(event.target.checked)} /> Contains spoilers</label>
      <span className="ml-auto">{body.length}/2000</span><Button disabled={busy || !body.trim()} type="submit">{parentId ? "Reply" : "Post"}</Button>
    </div>
  </form></Card>
}
