"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fetchJson, jsonPost } from "@/lib/client-api"

export function AccountEmailForm({ mode }: { mode: "verify" | "forgot" | "reset" }) {
  const token = useRef("")
  const [hasLink, setHasLink] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (mode === "forgot") return
    const fragment = window.location.hash.slice(1)
    if (fragment) {
      token.current = /^[A-Za-z0-9_-]{43}$/.test(fragment) ? fragment : ""
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search)
    }
    // Keep the link in memory only, even when React repeats the effect in development.
    if (token.current) setHasLink(true)
  }, [mode])

  const consume = mode !== "forgot" && hasLink
  const title = mode === "verify" ? "Verify your email" : mode === "reset" ? "Reset your password" : "Recover your account"

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setError("")
    setNotice("")
    setBusy(true)
    try {
      if (consume) {
        const password = String(data.get("password"))
        if (password !== data.get("confirm")) throw new Error("Passwords do not match.")
        await fetchJson(`/api/auth/email/${mode}`, jsonPost({ token: token.current, password }))
        token.current = ""
        setDone(true)
        setNotice(mode === "verify" ? "Email verified. You can now sign in." : "Password updated. Previous sessions have been signed out.")
      } else {
        await fetchJson(`/api/auth/email/request-${mode === "verify" ? "verification" : "reset"}`, jsonPost({ email: data.get("email") }))
        setNotice("If the account is eligible, an email will arrive shortly. Check your spam folder too.")
      }
    } catch (failure) {
      setError((failure as Error).message)
    } finally { setBusy(false) }
  }

  return <div className="auth-view auth-signin">
    <Card className="auth-card">
      <h1>{title}</h1>
      <p className="text-sm text-muted-foreground">{consume ? "Choose a password with at least 15 characters to finish. This will sign out previous sessions." : "Enter the email address associated with your account to request a link."}</p>
      {notice && <Alert role="status"><AlertDescription>{notice}</AlertDescription></Alert>}
      {error && <Alert role="alert" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {!done && <form onSubmit={submit}>
        {consume ? <>
          <div className="auth-field"><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" required minLength={15} maxLength={128} autoComplete="new-password" /></div>
          <div className="auth-field"><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" required minLength={15} maxLength={128} autoComplete="new-password" /></div>
        </> : <div className="auth-field"><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" /></div>}
        <Button size="lg" type="submit" disabled={busy}>{busy ? "Please wait…" : consume ? "Confirm password" : "Send email link"}</Button>
      </form>}
      {consume && !done && <Link className="text-sm text-link" href={mode === "verify" ? "/auth/verify-email" : "/auth/forgot-password"} onClick={() => { token.current = ""; setHasLink(false); setError("") }}>Request a new link</Link>}
      <Link className="text-sm text-link" href="/auth/signin">Back to sign in</Link>
    </Card>
    <a className="auth-photo-credit" href="https://commons.wikimedia.org/wiki/File:Pantages_Hollywood_night.jpg" target="_blank" rel="noreferrer">Photo: Calstanhope · CC0</a>
  </div>
}
