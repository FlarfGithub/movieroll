"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import { ArrowUpRight, Bookmark, ChevronDown, Compass, LogOut, Shield, UserRound, Users } from "lucide-react"
import { MemberAvatar } from "@/components/member-avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

const navigation = [
  { href: "/", name: "Discover", icon: Compass },
  { href: "/watchlist", name: "Watchlist", icon: Bookmark },
  { href: "/feed", name: "Community", icon: Users },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const { data: session, status } = useSession()
  const user = session?.user
  const items = user?.isAdmin ? [...navigation, { href: "/admin", name: "Moderation", icon: Shield }] : navigation

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" href="/" aria-label="MovieRoll home">
            <span>movieroll<span className="brand-period">.</span></span>
          </Link>
          <nav className="app-nav" aria-label="Main navigation">
            {items.map(({ href, name, icon: Icon }) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className="nav-item">
                <Icon size={17} aria-hidden="true" />
                <span>{name}</span>
              </Link>
            ))}
          </nav>
          <div className="account-actions">
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="account-menu" aria-label="Open account menu">
                    <MemberAvatar avatar={user.avatar} name={user.name || user.username} className="size-8" />
                    <span className="hidden sm:inline">{user.name || user.username}</span>
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-44">
                  <DropdownMenuItem asChild>
                    <Link href={"/profile/" + encodeURIComponent(user.username)}><UserRound /> My profile</Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void signOut({ callbackUrl: "/" })}><LogOut /> Sign out</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : status === "loading" ? (
              <div className="h-9 w-20" aria-hidden="true" />
            ) : (
              <>
                <Button asChild variant="ghost" className="signin-link"><Link href="/auth/signin">Sign in</Link></Button>
                <Button asChild variant="outline" className="join-link"><Link href="/auth/signup">Create account</Link></Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main-content" id="main-content" tabIndex={-1}>{children}</main>
      <footer className="app-footer">
        <span>MovieRoll</span>
        <Credits />
      </footer>
    </div>
  )
}

function Credits() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" className="credits-button">About & credits <ArrowUpRight aria-hidden="true" /></Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>About MovieRoll</DialogTitle>
        <DialogDescription>Spin for a movie or series, save it for later, and share discoveries with the community.</DialogDescription>
        <div className="grid gap-3 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">Made by Stan Eric Andrei (Flarf)</p>
          <p>Film descriptions are supplied by Wikipedia (<a className="text-link" href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>) and the Apple TV Store where available. Source links are shown in title details.</p>
          <p>Movie ratings (scaled to 10) are supplied by <a className="text-link" href="https://grouplens.org/datasets/movielens/" target="_blank" rel="noreferrer">MovieLens (GroupLens) <ArrowUpRight size={13} /></a>. TV data and ratings are provided by <a className="text-link" href="https://www.tvmaze.com/api" target="_blank" rel="noreferrer">TVmaze (CC BY-SA) <ArrowUpRight size={13} /></a>. Recent films are discovered through Wikipedia categories and <a className="text-link" href="https://www.wikidata.org/" target="_blank" rel="noreferrer">Wikidata (CC0)</a>.</p>
          <p>Auditorium photography by <a className="text-link" href="https://unsplash.com/photos/empty-red-cinema-seats-with-projector-beam-eg3kfOaN3U4" target="_blank" rel="noreferrer">Andrii Solok <ArrowUpRight size={13} /></a> on Unsplash.</p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
