"use client"

import { useState, type FormEvent } from "react"
import { signOut } from "next-auth/react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fetchJson, jsonPost } from "@/lib/client-api"

export function AccountDeletion() {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    setPending(true)
    try {
      await fetchJson("/api/profile/delete", jsonPost({ password: fields.get("password"), confirmation: fields.get("confirmation") }))
      form.reset()
      toast.success("Your account has been deleted.")
      await signOut({ callbackUrl: "/" })
    } catch (error) { toast.error((error as Error).message); setPending(false) }
  }

  return <Card className="p-4 mb-5 grid gap-3">
    <h2 className="font-bold">Account management</h2>
    {!open ? <div><Button variant="outline" size="sm" onClick={() => setOpen(true)}>Delete my account</Button></div> : <form onSubmit={remove} className="grid gap-3">
      <p className="text-sm text-muted-foreground">Permanently remove your profile, posts, replies to your posts, watchlist, rolls and social connections. Existing report evidence and moderation records may be retained. This cannot be undone.</p>
      <Label htmlFor="delete-password">Current password</Label><Input id="delete-password" name="password" type="password" autoComplete="current-password" maxLength={128} required disabled={pending} />
      <Label htmlFor="delete-confirmation">Type DELETE to confirm</Label><Input id="delete-confirmation" name="confirmation" pattern="DELETE" autoComplete="off" required disabled={pending} />
      <div className="flex gap-2"><Button variant="destructive" type="submit" disabled={pending}>Permanently delete account</Button><Button variant="outline" type="button" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>}
  </Card>
}
