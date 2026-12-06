"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { fetchJson, jsonPost } from "@/lib/client-api"

type Appeal = { status: "OPEN" | "ACCEPTED" | "REJECTED" | "SUPERSEDED"; statement: string; decision: string | null; createdAt: string; resolvedAt: string | null }
type Result = { banned: boolean; banReason: string | null; appeal: Appeal | null }

const labels = { OPEN: "Awaiting review", ACCEPTED: "Accepted", REJECTED: "Rejected", SUPERSEDED: "Closed" }

export function BanAppealForm() {
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const values = new FormData(form)
    const statement = String(values.get("statement") || "").trim()
    setBusy(true)
    setError("")
    setResult(null)
    try {
      setResult(await fetchJson<Result>("/api/appeals", jsonPost({ email: values.get("email"), password: values.get("password"), ...(statement ? { statement } : {}) })))
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      // Do not retain account credentials in component state.
      const password = form.elements.namedItem("password") as HTMLInputElement | null
      if (password) password.value = ""
      setBusy(false)
    }
  }

  return <section className="page-view">
    <header className="page-header"><h1>Account appeals</h1><p>Request a review of an account ban or check a previous appeal.</p></header>
    <Card className="max-w-xl p-5 space-y-4">
      <p className="text-sm text-muted-foreground">Verify your account details to see its appeal status. To submit an appeal, include an explanation. Each ban can be appealed once.</p>
      <form className="grid gap-3" onSubmit={submit}>
        <Label htmlFor="appeal-email">Email</Label><Input id="appeal-email" name="email" type="email" autoComplete="username" maxLength={254} required />
        <Label htmlFor="appeal-password">Password</Label><Input id="appeal-password" name="password" type="password" autoComplete="current-password" maxLength={128} required />
        <Label htmlFor="appeal-statement">Explanation (optional for status checks)</Label><Textarea id="appeal-statement" name="statement" maxLength={1500} placeholder="Explain why your account ban should be reviewed." rows={5} />
        <Button type="submit" disabled={busy}>{busy ? "Checking account…" : "Check or submit appeal"}</Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {result && <div role="status" className="border-t pt-4 space-y-2 break-words">
        <p className="font-medium">{result.banned ? "Account is banned" : "Account is not banned"}</p>
        {result.banReason && <p className="text-sm">Ban reason: {result.banReason}</p>}
        {result.appeal ? <><p className="text-sm font-medium">Appeal: {labels[result.appeal.status]}</p><p className="text-sm whitespace-pre-wrap">Your explanation: {result.appeal.statement}</p>{result.appeal.decision && <p className="text-sm whitespace-pre-wrap">Decision: {result.appeal.decision}</p>}</> : result.banned ? <p className="text-sm">No appeal has been submitted for this ban.</p> : <p className="text-sm">There is no ban to appeal.</p>}
      </div>}
      <Link href="/auth/signin" className="text-sm text-link">Return to sign in</Link>
    </Card>
  </section>
}
