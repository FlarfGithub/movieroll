'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { Heart, Film, Tv, Calendar, Clock, User as UserIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useToast } from '@/hooks/use-toast'

interface WatchlistItem {
  id: string
  title: string
  originalTitle?: string
  overview: string
  posterPath: string
  backdropPath?: string
  releaseDate?: string | null
  voteAverage: number
  voteCount: number
  popularity: number
  adult: boolean
  runtime?: number | null
  status?: string
  tagline?: string
  type: 'movie' | 'tv'
  year: number | null
  likeCount: number
  isLiked: boolean
  addedAt: string
}

interface UserProfile {
  id: string
  username: string
  name?: string
  bio?: string
  avatar?: string
  createdAt: string
  isActive: boolean
  isBanned: boolean
}

export default function ProfilePage() {
  const params = useParams()
  const username = params.username as string
  const { data: session } = useSession()
  const { toast } = useToast()
  
  const [user, setUser] = useState<UserProfile | null>(null)
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([])
  const [loading, setLoading] = useState(true)
  const [isOwnProfile, setIsOwnProfile] = useState(false)

  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        // Fetch user profile
        const userResponse = await fetch(`/api/users/${username}`)
        if (!userResponse.ok) {
          if (userResponse.status === 404) {
            toast({
              title: 'User Not Found',
              description: 'This user does not exist.',
              variant: 'destructive',
            })
            return
          }
          throw new Error('Failed to fetch user profile')
        }
        const userData = await userResponse.json()
        setUser(userData)

        // Check if this is the current user's profile
        setIsOwnProfile(session?.user?.username === username)

        // Fetch user's watchlist
        const watchlistResponse = await fetch(`/api/users/${username}/watchlist`)
        if (watchlistResponse.ok) {
          const watchlistData = await watchlistResponse.json()
          setWatchlist(watchlistData)
        }
      } catch (error) {
        console.error('Error fetching user profile:', error)
        toast({
          title: 'Error',
          description: 'Failed to load user profile.',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    }

    if (username) {
      fetchUserProfile()
    }
  }, [username, session, toast])

  const handleRemoveFromWatchlist = async (watchlistItemId: string) => {
    if (!isOwnProfile) return

    try {
      const response = await fetch(`/api/watchlist/${watchlistItemId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        throw new Error('Failed to remove from watchlist')
      }

      setWatchlist(prev => prev.filter(item => item.id !== watchlistItemId))
      toast({
        title: 'Removed from Watchlist',
        description: 'Item has been removed from your watchlist',
      })
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to remove from watchlist. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const renderStars = (rating: number) => {
    const fullStars = Math.floor(rating / 2)
    const hasHalfStar = (rating % 2) >= 1
    const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0)

    return (
      <div className="flex items-center gap-1">
        {[...Array(fullStars)].map((_, i) => (
          <Heart key={`full-${i}`} className="w-3 h-3 fill-current vintage-star" />
        ))}
        {hasHalfStar && <Heart className="w-3 h-3 fill-current vintage-star" />}
        {[...Array(emptyStars)].map((_, i) => (
          <Heart key={`empty-${i}`} className="w-3 h-3 vintage-star" />
        ))}
        <span className="ml-1 text-xs text-muted-foreground">{(rating || 0).toFixed(1)}</span>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background film-grain flex items-center justify-center">
        <div className="text-center">
          <div className="film-reel w-16 h-16 film-reel-spinning mx-auto mb-4" />
          <p className="text-muted-foreground">Loading profile...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-background film-grain flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">User Not Found</h1>
          <p className="text-muted-foreground">This user does not exist or has been banned.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background film-grain">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <h1 className="retro-title text-3xl md:text-4xl">MovieRoll</h1>
            {/* Navigation can be added here */}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto">
          {/* Profile Header */}
          <Card className="vintage-card mb-8">
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
                {/* Avatar */}
                <div className="flex-shrink-0">
                  <Avatar className="w-24 h-24">
                    <AvatarImage src={user.avatar} alt={user.username} />
                    <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                      {user.username.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                </div>

                {/* User Info */}
                <div className="flex-1 text-center md:text-left">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-4">
                    <div>
                      <h1 className="text-3xl font-bold mb-2 flex items-center justify-center md:justify-start gap-2">
                        <UserIcon className="w-6 h-6" />
                        {user.username}
                      </h1>
                      {user.name && (
                        <p className="text-lg text-muted-foreground">{user.name}</p>
                      )}
                      <p className="text-sm text-muted-foreground mt-1">
                        Member since {new Date(user.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    
                    {isOwnProfile && (
                      <Button variant="outline" className="mt-4 md:mt-0">
                        Edit Profile
                      </Button>
                    )}
                  </div>

                  {user.bio && (
                    <p className="text-muted-foreground mb-4 max-w-2xl">
                      {user.bio}
                    </p>
                  )}

                  {/* Stats */}
                  <div className="flex justify-center md:justify-start gap-6 text-sm">
                    <div className="flex items-center gap-1">
                      <Film className="w-4 h-4" />
                      <span>{watchlist.length} items</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Heart className="w-4 h-4" />
                      <span>
                        {watchlist.reduce((total, item) => total + item.likeCount, 0)} likes
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Watchlist Section */}
          <div>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Film className="w-6 h-6" />
                {isOwnProfile ? 'My Watchlist' : `${user.username}'s Watchlist`}
              </h2>
              {watchlist.length > 0 && (
                <p className="text-muted-foreground">{watchlist.length} items</p>
              )}
            </div>

            {watchlist.length === 0 ? (
              <Card className="vintage-card">
                <CardContent className="p-12 text-center">
                  <Film className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-xl font-semibold mb-2">No items in watchlist</h3>
                  <p className="text-muted-foreground">
                    {isOwnProfile 
                      ? 'Start exploring and add movies to your watchlist!'
                      : `${user.username} hasn\'t added any movies to their watchlist yet.`
                    }
                  </p>
                  {isOwnProfile && (
                    <Button className="mt-4 retro-button" onClick={() => window.location.href = '/'}>
                      Discover Movies
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {watchlist.map((item) => (
                  <Card key={item.id} className="vintage-card hover:scale-105 transition-transform">
                    <CardHeader className="pb-3">
                      <div className="relative">
                        <img
                          src={item.posterPath}
                          alt={item.title}
                          className="w-full h-64 object-cover rounded-lg vintage-border"
                        />
                        <div className="absolute top-2 right-2 flex gap-1">
                          <div className="bg-background/80 backdrop-blur-sm rounded px-2 py-1 text-xs">
                            {renderStars(item.voteAverage)}
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="space-y-3">
                        <div>
                          <CardTitle className="text-lg line-clamp-2 mb-1">
                            {item.title}
                          </CardTitle>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Badge variant="secondary" className="text-xs">
                              {item.type}
                            </Badge>
                            {item.year && (
                              <span>{item.year}</span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Heart className="w-3 h-3" />
                            <span>{item.likeCount}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>Added {new Date(item.addedAt).toLocaleDateString()}</span>
                          </div>
                        </div>

                        <p className="text-sm text-muted-foreground line-clamp-3">
                          {item.overview}
                        </p>

                        {isOwnProfile && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRemoveFromWatchlist(item.id)}
                            className="w-full"
                          >
                            Remove from Watchlist
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}