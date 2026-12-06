"use client"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <section className="page-view">
    <header className="page-header"><h1>Something went wrong</h1></header>
    <Card className="empty-card"><p>MovieRoll couldn’t load this page. Try again.</p><Button onClick={reset}>Try again</Button></Card>
  </section>
}
