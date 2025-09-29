'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { Heart, Film, Tv, Clock, User, MessageCircle, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'

interface SocialActivity {
  id: string
  type: 'roll' | 'watchlist'
  userId: string
  username: string
  userAvatar?: string
  userName?: string
  movieId?: string
  tvSeriesId?: string
  title: string
  posterPath: string
  rating?: number
  year?: number
  genres?: string[]
  overview?: string
  contentType: 'movie' | 'tv'
  createdAt: string
  likeCount: number
  isLiked: boolean
}

export default function FeedPage() {
  const { data: session } = useSession()
  const { toast } = useToast()
  
  const [activities, setActivities] = useState<SocialActivity[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('all')

  useEffect(() => {
    const fetchFeed = async () => {
      try {
        const response = await fetch('/api/feed')
        if (response.ok) {
          const data = await response.json()
          setActivities(data)
        }
      } catch (error) {
        console.error('Error fetching feed:', error)
        toast({
          title: 'Error',
          description: 'Failed to load social feed.',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    }

    fetchFeed()
  }, [toast])

  const handleLike = async (activityId: string, type: 'roll' | 'watchlist') => {
    if (!session) {
      toast({
        title: 'Authentication Required',
        description: 'Please sign in to like posts.',
        variant: 'destructive',
      })
      return
    }

    try {
      const response = await fetch(`/api/${type}/${activityId}/like`, {
        method: 'POST',
      })

      if (!response.ok) {
        throw new Error('Failed to like')
      }

      setActivities(prev => prev.map(activity => {
        if (activity.id === activityId && activity.type === type) {
          return {
            ...activity,
            likeCount: activity.isLiked ? activity.likeCount - 1 : activity.likeCount + 1,
            isLiked: !activity.isLiked,
          }
        }
        return activity
      }))
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to like. Please try again.',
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

  const filteredActivities = activities.filter(activity => {
    if (activeTab === 'all') return true
    return activity.type === activeTab
  })

  if (loading) {
    return (
      <div className="min-h-screen bg-background film-grain flex items-center justify-center">
        <div className="text-center">
          <div className="film-reel w-16 h-16 film-reel-spinning mx-auto mb-4" />
          <p className="text-muted-foreground">Loading social feed...</p>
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
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={() => window.location.href = '/'}>
                Back to Home
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Page Header */}
          <div className="text-center mb-8">
            <h2 className="text-3xl font-bold mb-4 flex items-center justify-center gap-2">
              <TrendingUp className="w-8 h-8" />
              Social Feed
            </h2>
            <p className="text-lg text-muted-foreground">
              See what the MovieRoll community is discovering and watching
            </p>
          </div>

          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab} className="mb-8">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="all" className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                All Activity
              </TabsTrigger>
              <TabsTrigger value="roll" className="flex items-center gap-2">
                <Film className="w-4 h-4" />
                Recent Rolls
              </TabsTrigger>
              <TabsTrigger value="watchlist" className="flex items-center gap-2">
                <Heart className="w-4 h-4" />
                Watchlist Adds
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Feed Content */}
          {filteredActivities.length === 0 ? (
            <Card className="vintage-card">
              <CardContent className="p-12 text-center">
                <MessageCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-xl font-semibold mb-2">No Activity Yet</h3>
                <p className="text-muted-foreground mb-4">
                  Be the first to discover and share amazing films!
                </p>
                <Button className="retro-button" onClick={() => window.location.href = '/'}>
                  Start Discovering
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              {filteredActivities.map((activity) => (
                <Card key={`${activity.type}-${activity.id}`} className="vintage-card hover:scale-[1.02] transition-transform">
                  <CardContent className="p-6">
                    <div className="flex gap-4">
                      {/* User Avatar */}
                      <div className="flex-shrink-0">
                        <Avatar className="w-12 h-12">
                          <AvatarImage src={activity.userAvatar} alt={activity.username} />
                          <AvatarFallback className="bg-primary text-primary-foreground">
                            {activity.username.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      </div>

                      {/* Content */}
                      <div className="flex-1">
                        {/* User Info and Action */}
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <a 
                                href={`/profile/${activity.username}`}
                                className="font-semibold hover:underline transition-colors"
                              >
                                {activity.userName || activity.username}
                              </a>
                              <span className="text-muted-foreground text-sm">@{activity.username}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              {activity.type === 'roll' ? (
                                <>
                                  <Film className="w-4 h-4" />
                                  <span>rolled</span>
                                </>
                              ) : (
                                <>
                                  <Heart className="w-4 h-4" />
                                  <span>added to watchlist</span>
                                </>
                              )}
                              <span>•</span>
                              <span>{new Date(activity.createdAt).toLocaleDateString()}</span>
                            </div>
                          </div>
                          
                          {activity.rating && (
                            <div className="flex items-center gap-1">
                              {renderStars(activity.rating)}
                            </div>
                          )}
                        </div>

                        {/* Movie/TV Info */}
                        <div className="flex gap-4">
                          {/* Poster */}
                          <div className="flex-shrink-0">
                            <img
                              src={activity.posterPath}
                              alt={activity.title}
                              className="w-20 h-28 object-cover rounded vintage-border"
                            />
                          </div>

                          {/* Details */}
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <h3 className="font-semibold text-lg">{activity.title}</h3>
                              <Badge variant="secondary" className="text-xs">
                                {activity.contentType}
                              </Badge>
                              {activity.year && (
                                <span className="text-sm text-muted-foreground">
                                  ({activity.year})
                                </span>
                              )}
                            </div>

                            {activity.genres && activity.genres.length > 0 && (
                              <div className="flex flex-wrap gap-1 mb-2">
                                {activity.genres.slice(0, 3).map((genre) => (
                                  <Badge key={genre} variant="outline" className="text-xs">
                                    {genre}
                                  </Badge>
                                ))}
                              </div>
                            )}

                            {activity.overview && (
                              <p className="text-sm text-muted-foreground line-clamp-2 mb-3">
                                {activity.overview}
                              </p>
                            )}

                            {/* Actions */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-4">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleLike(activity.id, activity.type)}
                                  className={`flex items-center gap-1 ${activity.isLiked ? 'text-red-500' : ''}`}
                                >
                                  <Heart className={`w-4 h-4 ${activity.isLiked ? 'fill-current' : ''}`} />
                                  <span>{activity.likeCount}</span>
                                </Button>
                              </div>
                              
                              <Button variant="outline" size="sm">
                                View Details
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}