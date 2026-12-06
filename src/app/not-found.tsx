import { Clapperboard } from "lucide-react"
import { EmptyState } from "@/components/page-parts"

export default function NotFound() {
  return <section className="page-view">
    <header className="page-header"><h1>Page unavailable</h1></header>
    <EmptyState icon={Clapperboard} title="This page can’t be found" description="Head back to discovery to find your next watch." href="/" action="Discover" />
  </section>
}
