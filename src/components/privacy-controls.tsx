"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { fetchJson, jsonPost } from "@/lib/client-api"

type Restriction = { kind: "BLOCK" | "MUTE"; target: { username: string } }
type RestrictionPage = { items: Restriction[]; hasNext: boolean }

export function PrivacyControls({ username, own, watchlistPrivate, muted }: { username: string; own: boolean; watchlistPrivate: boolean; muted: boolean }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [list, setList] = useState<RestrictionPage | null>(null)
  const [page, setPage] = useState(1)

  async function load(next: number) {
    setList(await fetchJson("/api/profile/restrictions?page=" + next))
    setPage(next)
  }
  async function run(action: () => Promise<void>) {
    setPending(true)
    try { await action() }
    catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }
  async function restrict(target: string, kind: Restriction["kind"], enabled: boolean) {
    await fetchJson("/api/profile/restrictions", jsonPost({ username: target, kind, enabled }))
    toast.success(enabled ? (kind === "BLOCK" ? "Member blocked." : "Member muted.") : "Restriction removed.")
    if (own) {
      await load(1)
      router.refresh()
    } else if (kind === "BLOCK" && enabled) {
      router.push("/feed")
      router.refresh()
    } else router.refresh()
  }

  return own ? <Card className="p-4 mb-5 grid gap-3">
    <h2 className="font-bold">Privacy & community</h2>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={watchlistPrivate} disabled={pending} onChange={event => {
      const value = event.target.checked
      void run(async () => {
        await fetchJson("/api/profile/privacy", { ...jsonPost({ watchlistPrivate: value }), method: "PATCH" })
        router.refresh()
        toast.success("Privacy updated.")
      })
    }} /> Keep my watchlist private</label>
    <p className="text-xs text-muted-foreground">Your saved titles are hidden from other members and visitors. Reviews and rolls remain public.</p>
    <div><Button variant="outline" size="sm" disabled={pending} onClick={() => list ? setList(null) : void run(() => load(1))}>{list ? "Close restrictions" : "Manage blocked and muted members"}</Button></div>
    {list && <div className="grid gap-2">
      {!list.items.length && <p className="text-sm text-muted-foreground">No restrictions on this page.</p>}
      {list.items.map(item => <div key={item.kind + item.target.username} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm"><span>@{item.target.username} · {item.kind === "BLOCK" ? "Blocked" : "Muted"}</span><Button variant="outline" size="sm" disabled={pending} onClick={() => void run(() => restrict(item.target.username, item.kind, false))}>Remove</Button></div>)}
      <div className="flex gap-2"><Button size="sm" variant="outline" disabled={pending || page === 1} onClick={() => void run(() => load(page - 1))}>Previous</Button><Button size="sm" variant="outline" disabled={pending || !list.hasNext} onClick={() => void run(() => load(page + 1))}>Next</Button></div>
    </div>}
  </Card> : <div className="flex gap-2 mb-5">
    <Button size="sm" variant="outline" disabled={pending} onClick={() => void run(() => restrict(username, "MUTE", !muted))}>{muted ? "Unmute" : "Mute"}</Button>
    <Button size="sm" variant="outline" disabled={pending} onClick={() => {
      if (window.confirm("Block this member? You will no longer see each other's activity while signed in, and existing follows will be removed.")) void run(() => restrict(username, "BLOCK", true))
    }}>Block</Button>
  </div>
}
