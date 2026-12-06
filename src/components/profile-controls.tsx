"use client"
import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { UserPlus, UserCheck, Pencil, Flag } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"

type Stats = { followers: number; following: number; followed: boolean }
export function ProfileControls({ id, username, name, bio, avatar, own, signedIn, stats }: { id: string; username: string; name: string | null; bio: string | null; avatar?: string | null; own: boolean; signedIn: boolean; stats: Stats }) {
  const router = useRouter()
  const { update } = useSession()
  const [editing, setEditing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Stats>()
  const current = result ?? stats
  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    try {
      await fetchJson("/api/reports", jsonPost({ kind: fields.get("kind"), id, reason: fields.get("reason") }))
      setReporting(false); toast.success("Profile report submitted.")
    } catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }
  async function follow() {
    setPending(true)
    try { setResult(await fetchJson("/api/users/" + encodeURIComponent(username) + "/follow", jsonPost({ follow: !current.followed }))); router.refresh() }
    catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }
  async function changeAvatar(file: File | null) {
    setPending(true)
    try {
      if (file && file.size > 512000) throw new Error("Choose a picture under 500 KB.")
      const image = file ? await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(",")[1])
        reader.onerror = reject
        reader.readAsDataURL(file)
      }) : null
      await fetchJson("/api/profile/avatar", jsonPost({ image }))
      await update(); router.refresh(); toast.success("Profile picture updated.")
    } catch (error) { toast.error((error as Error).message || "Could not read the picture.") } finally { setPending(false) }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    try {
      await fetchJson("/api/profile", { ...jsonPost({ name: fields.get("name"), bio: fields.get("bio") }), method: "PATCH" })
      setEditing(false); router.refresh(); toast.success("Profile updated.")
    } catch (error) { toast.error((error as Error).message) }
    finally { setPending(false) }
  }
  return <div className="mb-5 grid gap-3">
    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground"><span><strong className="text-foreground">{current.followers}</strong> followers</span><span><strong className="text-foreground">{current.following}</strong> following</span>
      {own ? <Button variant="outline" size="sm" onClick={() => setEditing(!editing)}><Pencil /> Edit profile</Button> : signedIn ? <Button variant={current.followed ? "outline" : "default"} size="sm" disabled={pending} onClick={() => void follow()}>{current.followed ? <UserCheck /> : <UserPlus />}{current.followed ? "Following" : "Follow"}</Button> : null}
      {signedIn && !own && <Button variant="outline" size="sm" disabled={pending} onClick={() => setReporting(!reporting)}><Flag /> Report profile</Button>}
    </div>
    {reporting && signedIn && !own && <Card className="p-4"><form onSubmit={report} className="grid gap-3"><Label htmlFor="report-kind">What are you reporting?</Label><select id="report-kind" name="kind" className="rounded-md border bg-background p-2"><option value="profile-username">Username</option>{name && <option value="profile-name">Display name</option>}{bio && <option value="profile-bio">Bio</option>}{avatar && <option value="profile-avatar">Profile picture</option>}</select><Label htmlFor="report-reason">Reason</Label><Textarea id="report-reason" name="reason" minLength={5} maxLength={280} required /><div className="flex gap-2"><Button type="submit" disabled={pending}>Submit report</Button><Button type="button" variant="outline" disabled={pending} onClick={() => setReporting(false)}>Cancel</Button></div></form></Card>}
    {editing && <Card className="p-4"><div className="grid gap-2 mb-4"><Label htmlFor="avatar-file">Profile picture (JPEG, PNG or WebP, max 500 KB)</Label><Input id="avatar-file" type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={event => { const file = event.target.files?.[0]; if (file) void changeAvatar(file) }} />{avatar && <Button size="sm" variant="outline" disabled={pending} onClick={() => void changeAvatar(null)}>Remove picture</Button>}</div><form onSubmit={save} className="grid gap-3"><Label htmlFor="profile-name">Display name</Label><Input id="profile-name" name="name" defaultValue={name ?? ""} maxLength={60} /><Label htmlFor="profile-bio">Bio</Label><Textarea id="profile-bio" name="bio" defaultValue={bio ?? ""} maxLength={280} /><div className="flex gap-2"><Button disabled={pending} type="submit">Save changes</Button><Button type="button" variant="outline" onClick={() => setEditing(false)}>Cancel</Button></div></form></Card>}
  </div>
}
