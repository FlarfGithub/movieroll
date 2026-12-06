"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"
import { signIn } from "next-auth/react"
import { ArrowRight, LoaderCircle } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fetchJson, jsonPost } from "@/lib/client-api"

function localDestination(value?: string) {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u0020]/.test(value)) return "/"
  return value
}

export function AuthForm({ mode, callbackUrl }: { mode: "signin" | "signup"; callbackUrl?: string }) {
  const signup = mode === "signup"
  const destination = localDestination(callbackUrl)
  const suffix = destination === "/" ? "" : "?callbackUrl=" + encodeURIComponent(destination)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const values = new FormData(event.currentTarget)
    const email = String(values.get("email"))
    const password = String(values.get("password"))
    let created = false
    setError("")
    setNotice("")
    setBusy(true)

    try {
      if (signup) {
        const registration = await fetchJson<{ verificationRequired: boolean; verificationSent: boolean }>("/api/auth/register", jsonPost({ username: values.get("username"), email, password }))
        created = true
        if (registration.verificationRequired) {
          setNotice(registration.verificationSent ? "Check your inbox to verify your email and set your password." : "Your account was created, but the verification email could not be sent. Request a new link.")
          return
        }
      }
      const result = await signIn("credentials", { email, password, callbackUrl: destination, redirect: false })
      if (!result?.ok || result.error) {
        setError(created ? "Your account was created. Sign in to continue." : "Sign-in failed. Check your email and password, or try again later.")
        return
      }
      window.location.assign(destination)
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={signup ? "auth-view auth-signup" : "auth-view auth-signin"}>
      <Card className="auth-card">
        <div className="space-y-2">
          <h1>{signup ? "Create an account" : "Welcome back"}</h1>
          <p className="text-sm text-muted-foreground">
            {signup ? "Save titles and join the community. Signed-in rolls and saved titles appear on your public profile." : "Sign in to your MovieRoll account."}
          </p>
        </div>
        <form onSubmit={submit}>
          {notice && <Alert role="status"><AlertDescription>{notice} <Link className="underline" href="/auth/verify-email">Verify email</Link></AlertDescription></Alert>}
          {error && <Alert role="alert" variant="destructive"><AlertDescription>{error} {signup && <Link className="underline" href={"/auth/signin" + suffix}>Go to sign in</Link>}</AlertDescription></Alert>}
          {signup && <div className="auth-field">
            <Label htmlFor="username">Username</Label>
            <Input id="username" name="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="username" aria-describedby="username-help" />
            <p className="text-xs text-muted-foreground" id="username-help">3–20 letters, numbers, or underscores.</p>
          </div>}
          <div className="auth-field">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required autoComplete={signup ? "email" : "username"} maxLength={254} />
          </div>
          <div className="auth-field">
            <Label htmlFor="password">Password</Label>
            <Input id="password" name="password" type="password" required minLength={signup ? 15 : undefined} maxLength={128}
              autoComplete={signup ? "new-password" : "current-password"} aria-describedby={signup ? "password-help" : undefined} />
            {signup && <p className="text-xs text-muted-foreground" id="password-help">Use at least 15 characters. A passphrase works well.</p>}
          </div>
          <Button size="lg" type="submit" disabled={busy}>
            {signup ? "Create account" : "Sign in"} {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
          </Button>
        </form>
        <p className="text-sm text-muted-foreground">
          {signup ? "Already have an account?" : "New to MovieRoll?"}{" "}
          <Link className="text-link" href={(signup ? "/auth/signin" : "/auth/signup") + suffix}>{signup ? "Sign in" : "Create an account"}</Link>
        </p>
        {!signup && <div className="flex flex-wrap gap-3 text-sm">
          <Link className="text-link" href="/auth/forgot-password">Forgot password?</Link>
          <Link className="text-link" href="/auth/verify-email">Verify email</Link>
          <Link className="text-link" href="/auth/appeal">Appeal an account ban</Link>
        </div>}
      </Card>
      <a className="auth-photo-credit" href={signup ? "https://commons.wikimedia.org/wiki/File:Projector_running.jpg" : "https://commons.wikimedia.org/wiki/File:Pantages_Hollywood_night.jpg"} target="_blank" rel="noreferrer">{signup ? "Photo: Christian Razukas · CC BY-SA 2.0" : "Photo: Calstanhope · CC0"}</a>
    </div>
  )
}
