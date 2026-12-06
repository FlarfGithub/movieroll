"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Ellipsis, Search } from "lucide-react"
import { toast } from "sonner"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"
import { ReportQueue } from "@/components/report-queue"
import { CatalogAdmin } from "@/components/catalog-admin"
import { AppealQueue } from "@/components/appeal-queue"
import { ContentAppealQueue } from "@/components/content-appeals"

type Account = {
  id: string; username: string; name: string | null; email: string; isAdmin: boolean; isBanned: boolean; isActive: boolean; bannedReason: string | null;
  _count: { rolls: number; watchlist: number }
}
type Log = { id: string; action: string; reason: string | null; entityId: string | null; entityType: string; targetUsername: string | null; targetTitle: string | null; reportReason: string | null; currentContent: string | null; createdAt: Date; admin: { username: string }; user: { username: string } | null }
type ProfileAction = "name" | "bio" | "avatar"
type Action = "ban" | "unban" | "delete" | ProfileAction
type Selection = { user: Account; action: Action }

const date = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" })
const actions: Record<string, string> = { BAN_USER: "Banned account", UNBAN_USER: "Restored account", DELETE_USER: "Deleted account", REMOVE_ACTIVITY: "Removed activity", DISMISS_REPORT: "Dismissed report", CLEAR_PROFILE_FIELD: "Cleared profile field", RESOLVE_RELATED_REPORT: "Resolved related report", ACCEPT_BAN_APPEAL: "Accepted ban appeal", REJECT_BAN_APPEAL: "Rejected ban appeal", ACCEPT_CONTENT_APPEAL: "Accepted content appeal", REJECT_CONTENT_APPEAL: "Rejected content appeal" }
const labels: Record<Action, string> = { ban: "Ban account", unban: "Restore account", delete: "Delete account", name: "Clear display name", bio: "Clear bio", avatar: "Clear profile picture" }
function isProfileAction(action: Action): action is ProfileAction { return action === "name" || action === "bio" || action === "avatar" }

export function AdminPanel({ users, history, query, queue, children, section, appeals, contentAppeals, resolved }: { section: string; users: Account[]; history: Log[]; query: string; queue: React.ComponentProps<typeof ReportQueue>; children: ReactNode; appeals: { items: React.ComponentProps<typeof AppealQueue>["items"]; openCount: number }; contentAppeals: { items: React.ComponentProps<typeof ContentAppealQueue>["items"]; openCount: number }; resolved: boolean }) {
  const router = useRouter()
  const [selection, setSelection] = useState<Selection | null>(null)

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const term = String(new FormData(event.currentTarget).get("q") || "").trim()
    router.push("/admin?" + new URLSearchParams({ tab: section, q: term }))
  }

  return (
    <Tabs value={section} onValueChange={tab => router.push("/admin?" + new URLSearchParams({ tab }))}>
      <TabsList className="h-auto flex-wrap" aria-label="Moderation sections"><TabsTrigger value="accounts">Accounts</TabsTrigger><TabsTrigger value="reports">Reports ({queue.openCount})</TabsTrigger><TabsTrigger value="appeals">Ban appeals ({appeals.openCount})</TabsTrigger><TabsTrigger value="content-appeals">Content appeals ({contentAppeals.openCount})</TabsTrigger><TabsTrigger value="history">Audit log</TabsTrigger><TabsTrigger value="catalog">Live catalog</TabsTrigger></TabsList>
      <TabsContent value="catalog" className="mt-4"><CatalogAdmin /></TabsContent>
      <TabsContent value="accounts" className="mt-4">
        <form className="admin-search mb-4" onSubmit={search}>
          <Input name="q" type="search" defaultValue={query} key={query} maxLength={100} aria-label="Search accounts" placeholder="Search by username or email" />
          <Button type="submit" variant="outline"><Search /> Search</Button>
        </form>
        <Card className="overflow-hidden p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Account</TableHead><TableHead>Status</TableHead><TableHead>Rolls</TableHead><TableHead>Saves</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="whitespace-normal"><p className="font-bold">@{user.username}</p><p className="text-xs text-muted-foreground">{user.email}</p></TableCell>
                  <TableCell className="whitespace-normal"><Badge variant={user.isBanned ? "outline" : "secondary"}>{user.isAdmin ? "Admin" : user.isBanned ? "Banned" : user.isActive ? "Active" : "Inactive"}</Badge>{user.isBanned && user.bannedReason && <p className="mt-1 text-xs text-muted-foreground break-words">{user.bannedReason}</p>}</TableCell>
                  <TableCell>{user._count.rolls}</TableCell><TableCell>{user._count.watchlist}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={"Actions for " + user.username}><Ellipsis /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {(["name", "bio", "avatar"] as const).map(action => <DropdownMenuItem key={action} onSelect={() => setSelection({ user, action })}>{labels[action]}</DropdownMenuItem>)}
                        {!user.isAdmin && <DropdownMenuItem onSelect={() => setSelection({ user, action: user.isBanned ? "unban" : "ban" })}>{user.isBanned ? "Restore account" : "Ban account"}</DropdownMenuItem>}
                        {!user.isAdmin && <DropdownMenuItem variant="destructive" onSelect={() => setSelection({ user, action: "delete" })}>Delete account</DropdownMenuItem>}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
              {!users.length && <TableRow><TableCell colSpan={5} className="h-16 text-center text-muted-foreground">No accounts match this search.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
      </TabsContent>
      <TabsContent value="reports" className="mt-4"><ReportQueue {...queue} /></TabsContent>
      <TabsContent value="appeals" className="mt-4"><AppealQueue items={appeals.items} resolved={resolved} /></TabsContent>
      <TabsContent value="content-appeals" className="mt-4"><ContentAppealQueue items={contentAppeals.items} resolved={resolved} /></TabsContent>
      <TabsContent value="history" className="mt-4">
        <form className="admin-search mb-4" onSubmit={search}><Input name="q" type="search" key={query} defaultValue={query} maxLength={100} aria-label="Search audit log" placeholder="Search actor, target, reason or action" /><Button type="submit" variant="outline"><Search /> Search</Button><Button asChild variant="outline"><a href={"/api/admin/audit?" + new URLSearchParams({ q: query })} download="movieroll-audit.json">Export JSON</a></Button></form>
        <p className="mb-3 text-xs text-muted-foreground">Export includes up to the latest 1,000 matching entries.</p>
        <Card className="p-5">
          {history.length ? <ul className="divide-y">
            {history.map((entry) => <li key={entry.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-bold">{actions[entry.action] ?? entry.action}</p>
                <time dateTime={entry.createdAt.toISOString()} className="text-xs text-muted-foreground">{date.format(entry.createdAt)}</time></div>
              <p className="break-all text-xs text-muted-foreground">By @{entry.admin.username} · {entry.targetUsername ? "@" + entry.targetUsername : entry.entityId} · {entry.entityType}</p>
              {entry.targetTitle && <p className="text-sm whitespace-pre-wrap break-words">{entry.targetTitle}</p>}
              {entry.currentContent && entry.currentContent !== entry.targetTitle && <p className="text-sm whitespace-pre-wrap break-words">Reviewed content: {entry.currentContent}</p>}
              {entry.reportReason && <p className="text-sm break-words">Reported: {entry.reportReason}</p>}
              {entry.reason && <p className="text-sm break-words">Decision: {entry.reason}</p>}
            </li>)}
          </ul> : <p className="text-sm text-muted-foreground">There are no moderation entries yet.</p>}
        </Card>
      </TabsContent>
      {section !== "catalog" && children}
      {selection && <ModerationDialog selection={selection} close={() => setSelection(null)} refresh={() => router.refresh()} />}
    </Tabs>
  )
}

function ModerationDialog({ selection, close, refresh }: { selection: Selection; close: () => void; refresh: () => void }) {
  const { user, action } = selection
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const reason = new FormData(event.currentTarget).get("reason")
    const base = "/api/admin/users/" + encodeURIComponent(user.id)
    setPending(true)
    setError("")
    try {
      if (action === "delete") await fetchJson(base, { method: "DELETE" })
      else if (isProfileAction(action)) await fetchJson(base, { ...jsonPost({ field: action, reason }), method: "PATCH" })
      else await fetchJson(base + "/ban", jsonPost({ ban: action === "ban", reason }))
      close()
      refresh()
      toast.success(isProfileAction(action) ? "Profile field cleared." : action === "delete" ? "Account deleted." : action === "ban" ? "Account banned." : "Account access restored.")
    } catch (failure) {
      setError((failure as Error).message)
      setPending(false)
    }
  }

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !pending) close() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{labels[action]}</AlertDialogTitle>
          <AlertDialogDescription>
            {isProfileAction(action) ? "Clear this field for @" + user.username + " and record your reason in the audit log." : action === "delete" ? "Permanently remove @" + user.username + " and their watchlist and activity." :
              action === "ban" ? "Revoke access and hide activity for @" + user.username + "." : "Allow @" + user.username + " to sign in again."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          {(action === "ban" || isProfileAction(action)) && <div className="grid gap-2"><Label htmlFor="ban-reason">Reason</Label><Textarea name="reason" id="ban-reason" required minLength={isProfileAction(action) ? 5 : undefined} maxLength={isProfileAction(action) ? 500 : 280} /></div>}
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button type="submit" variant={action === "unban" ? "default" : "destructive"} disabled={pending}>{pending ? "Working…" : labels[action]}</Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  )
}
