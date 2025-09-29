'use client'

import { useState, useEffect } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import { Heart, Star, Film, Tv, Play, ExternalLink, User, Filter, Bookmark, BookmarkCheck, ThumbsUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'

interface Genre {
  id: number
  name: string
}

interface StreamingProvider {
  name: string
  link?: string
  logoPath?: string
}

interface MovieResult {
  id: string
  tmdbId: number
  title: string
  originalTitle?: string
  year: number | null
  posterPath: string
  backdropPath?: string
  rating: number
  genres: string[]
  overview: string
  type: 'movie' | 'tv'
  streamingProviders: StreamingProvider[]
  releaseDate?: string | null
  runtime?: number | null
  status?: string
  tagline?: string
}

interface TVResult {
  id: string
  tmdbId: number
  name: string
  originalName?: string
  year: number | null
  posterPath: string
  backdropPath?: string
  rating: number
  genres: string[]
  overview: string
  type: 'movie' | 'tv'
  streamingProviders: StreamingProvider[]
  firstAirDate?: string | null
  lastAirDate?: string | null
  episodeRunTime?: number | null
  numberOfSeasons?: number | null
  numberOfEpisodes?: number | null
  status?: string
  tagline?: string
}

export default function Home() {
  const [isSpinning, setIsSpinning] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [selectedType, setSelectedType] = useState<'movie' | 'tv'>('movie')
  const [currentResult, setCurrentResult] = useState<MovieResult | TVResult | null>(null)
  const [isInWatchlist, setIsInWatchlist] = useState(false)
  const [likeCount, setLikeCount] = useState(0)
  const [isLiked, setIsLiked] = useState(false)
  const [genres, setGenres] = useState<Genre[]>([])
  const [selectedGenre, setSelectedGenre] = useState<string>('')
  const [selectedYear, setSelectedYear] = useState<string>('')
  const [minRating, setMinRating] = useState<string>('none')
  const [hasSpun, setHasSpun] = useState(false)
  const [expandedOverview, setExpandedOverview] = useState<string | null>(null)
  const { data: session, status } = useSession()
  const { toast } = useToast()

  // Fetch genres on component mount
  useEffect(() => {
    const fetchGenres = async () => {
      try {
        const response = await fetch('/api/genres')
        const data = await response.json()
        setGenres(data)
      } catch (error) {
        console.error('Error fetching genres:', error)
      }
    }
    fetchGenres()
  }, [])

  const handleSpin = async () => {
    if (isSpinning) return

    setIsSpinning(true)
    setIsLoading(true)
    setHasSpun(true)
    
    // Auto-scroll to loading section after spin with better timing
    setTimeout(() => {
      const loadingElement = document.querySelector('[data-loading-section]')
      if (loadingElement) {
        loadingElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }, 300)
    
    try {
      const params = new URLSearchParams()
      if (selectedGenre) params.append('genreId', selectedGenre)
      if (selectedYear) params.append('year', selectedYear)
      if (minRating && minRating !== 'none') params.append('minRating', minRating)

      const endpoint = selectedType === 'movie' ? '/api/movies/random' : '/api/tv/random'
      
      const response = await fetch(`${endpoint}?${params}`)
      
      if (!response.ok) {
        toast({
          title: 'Error',
          description: 'Failed to fetch recommendation. Please try again.',
          variant: 'destructive',
        })
        return
      }
      
      const result = await response.json()
    
      setCurrentResult(result)
      setIsInWatchlist(false)
      setIsLiked(false)
      
      toast({
        title: '🎬 New Recommendation!',
        description: `Check out "${selectedType === 'movie' ? result.title : result.name}"`,
      })
    } catch (error) {
      console.error('Error fetching recommendation:', error)
      toast({
        title: 'Error',
        description: 'Failed to fetch recommendation. Please try again.',
        variant: 'destructive',
      })
    } finally {
      // Add delay before camera reappears for dramatic effect
      setTimeout(() => {
        setIsSpinning(false)
      }, 800)
      setIsLoading(false)
    }
  }

  const handleAddToWatchlist = async () => {
    if (!session) {
      toast({
        title: 'Authentication Required',
        description: 'Please sign in to add movies to your watchlist',
        variant: 'destructive',
      })
      return
    }

    if (!currentResult) return

    try {
      const response = await fetch('/api/watchlist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tmdbId: currentResult.tmdbId,
          type: currentResult.type,
        }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to add to watchlist')
      }

      setIsInWatchlist(true)
      toast({
        title: 'Added to Watchlist',
        description: `${'title' in currentResult ? currentResult.title : currentResult.name} has been added to your watchlist`,
      })
    } catch (error) {
      if (error instanceof Error && error.message === 'Item already in watchlist') {
        setIsInWatchlist(true)
        toast({
          title: 'Already in Watchlist',
          description: 'This item is already in your watchlist',
        })
      } else {
        toast({
          title: 'Error',
          description: 'Failed to add to watchlist. Please try again.',
          variant: 'destructive',
        })
      }
    }
  }

  const handleLike = async () => {
    if (!session) {
      toast({
        title: 'Authentication Required',
        description: 'Please sign in to like movies',
        variant: 'destructive',
      })
      return
    }

    if (!currentResult) return

    try {
      // For now, we'll simulate the like functionality since we don't have roll IDs yet
      // In a real implementation, this would create a roll and then like it
      setIsLiked(!isLiked)
      setLikeCount(prev => isLiked ? prev - 1 : prev + 1)
      
      toast({
        title: isLiked ? 'Removed Like' : 'Added Like',
        description: isLiked 
          ? 'You removed your like from this movie'
          : 'You liked this movie',
      })
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to like. Please try again.',
        variant: 'destructive',
      })
    }
  }

  const toggleOverview = (resultId: string) => {
    setExpandedOverview(expandedOverview === resultId ? null : resultId)
  }

  const renderOverview = (overview: string, resultId: string) => {
    const maxLength = 200
    const shouldTruncate = overview.length > maxLength
    const isExpanded = expandedOverview === resultId
    
    if (!shouldTruncate || isExpanded) {
      return (
        <>
          {overview}
          {shouldTruncate && (
            <button 
              onClick={() => toggleOverview(resultId)}
              className="ml-1 text-primary hover:underline text-xs"
            >
              Show less
            </button>
          )}
        </>
      )
    }
    
    return (
      <>
        {overview.substring(0, maxLength)}...
        <button 
          onClick={() => toggleOverview(resultId)}
          className="ml-1 text-primary hover:underline text-xs"
        >
          Read more
        </button>
      </>
    )
  }

  const renderStars = (rating: number) => {
    // Handle undefined or null rating - rating is already on 5-star scale from API
    const safeRating = rating || 0
    const fullStars = Math.floor(safeRating)
    const hasHalfStar = (safeRating % 1) >= 0.5
    const emptyStars = Math.max(0, 5 - fullStars - (hasHalfStar ? 1 : 0))

    return (
      <div className="flex items-center gap-1">
        {fullStars > 0 && [...Array(fullStars)].map((_, i) => (
          <Star key={`full-${i}`} className="w-4 h-4 fill-current vintage-star" />
        ))}
        {hasHalfStar && <Star className="w-4 h-4 fill-current vintage-star" />}
        {emptyStars > 0 && [...Array(emptyStars)].map((_, i) => (
          <Star key={`empty-${i}`} className="w-4 h-4 vintage-star" />
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{safeRating.toFixed(1)}</span>
      </div>
    )
  }

  // Generate year options (current year back to 1950)
  const currentYear = new Date().getFullYear()
  const nextYear = currentYear + 1
  const years = Array.from({ length: nextYear - 1949 }, (_, i) => nextYear - i)

  return (
    <div className="min-h-screen bg-background film-grain">
      {/* Header */}
      <header className="border-b border-border/50 bg-card/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 md:py-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <h1 className="retro-title text-2xl sm:text-3xl md:text-4xl">MovieRoll</h1>
            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 md:gap-4 w-full sm:w-auto">
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => window.location.href = '/feed'}>
                Social Feed
              </Button>
              {session?.user?.isAdmin && (
                <Button variant="destructive" size="sm" className="w-full sm:w-auto" onClick={() => window.location.href = '/admin'}>
                  Admin Panel
                </Button>
              )}
              {status === 'loading' ? (
                <div className="w-20 h-8 bg-muted animate-pulse rounded" />
              ) : session ? (
                <div className="flex flex-wrap items-center justify-center gap-2 md:gap-3 w-full sm:w-auto">
                  <div className="flex items-center gap-2 text-sm">
                    <User className="w-4 h-4" />
                    <a 
                      href={`/profile/${session.user?.username}`} 
                      className="hover:underline transition-colors"
                    >
                      {session.user?.username || session.user?.name}
                    </a>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => signOut()}>
                    Sign Out
                  </Button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => signIn()}>
                    Sign In
                  </Button>
                  <Button size="sm" className="retro-button" onClick={() => signIn()}>
                    Sign Up
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-12">
        <div className="max-w-4xl mx-auto">
          {/* Hero Section */}
          <div className="text-center mb-12 fade-in">
            <h2 className="text-2xl md:text-3xl font-bold mb-4 text-foreground">
              Discover Your Next Favorite Film
            </h2>
            <p className="text-lg text-muted-foreground mb-8">
                Spin the vintage camera roll and get personalized movie recommendations
              </p>

            {/* Filters */}
            <div className="bg-card/50 backdrop-blur-sm rounded-lg p-6 mb-8 vintage-border">
              <div className="flex items-center gap-2 mb-4">
                <Filter className="w-4 h-4" />
                <h3 className="font-semibold">Filters</h3>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {/* Type Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type</label>
                  <div className="flex gap-2">
                    <Button
                      variant={selectedType === 'movie' ? 'default' : 'outline'}
                      onClick={() => setSelectedType('movie')}
                      size="sm"
                      className="flex-1"
                    >
                      <Film className="w-4 h-4 mr-1" />
                      Movies
                    </Button>
                    <Button
                      variant={selectedType === 'tv' ? 'default' : 'outline'}
                      onClick={() => setSelectedType('tv')}
                      size="sm"
                      className="flex-1"
                    >
                      <Tv className="w-4 h-4 mr-1" />
                      TV
                    </Button>
                  </div>
                </div>

                {/* Genre Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Genre</label>
                  <Select value={selectedGenre} onValueChange={setSelectedGenre}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All Genres" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Genres</SelectItem>
                      {genres.map((genre) => (
                        <SelectItem key={genre.id} value={genre.id.toString()}>
                          {genre.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Year Selection */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Year</label>
                  <Select value={selectedYear} onValueChange={setSelectedYear}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All Years" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Years</SelectItem>
                      {years.map((year) => (
                        <SelectItem key={year} value={year.toString()}>
                          {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Minimum Rating */}
                <div className="space-y-2">
                  <label className="text-sm font-medium">Min IMDb Rating</label>
                  <Select value={minRating} onValueChange={setMinRating}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Min Rating" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No minimum rating</SelectItem>
                      <SelectItem value="7">7.0+ IMDb</SelectItem>
                      <SelectItem value="6">6.0+ IMDb</SelectItem>
                      <SelectItem value="5">5.0+ IMDb</SelectItem>
                      <SelectItem value="4">4.0+ IMDb</SelectItem>
                      <SelectItem value="3">3.0+ IMDb</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Camera Roll - Rectangle Style */}
            <div className="flex justify-center mb-10 md:mb-16">
              <div className="camera-roll">
                <div 
                  className={`camera-roll-inner relative w-72 h-28 sm:w-80 sm:h-32 md:w-[24rem] md:h-40 flex items-center justify-center cursor-pointer transition-all duration-500 ${isSpinning ? 'spin-roll opacity-0' : 'hover:scale-105 hover:shadow-xl'} ${isSpinning ? 'invisible' : 'visible'}`}
                  onClick={handleSpin}
                >
                  {/* Camera Body - Updated to match site colors */}
                  <div className="absolute inset-0 bg-gradient-to-br from-amber-900 via-amber-800 to-amber-950 border-4 border-amber-700 shadow-2xl rounded-lg"></div>
                  
                  {/* Camera Lens */}
                  <div className="relative z-20 flex items-center justify-center">
                    <div className="w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 bg-black rounded-full border-4 border-amber-600 shadow-inner">
                      <div className="absolute inset-2 bg-gradient-radial from-amber-900 via-amber-800 to-amber-700 rounded-full border border-amber-500"></div>
                      <div className="absolute top-3 right-3 w-5 h-5 bg-amber-200/50 rounded-full"></div>
                    </div>
                    
                    {/* Film Reel - Only shows when spinning */}
                    {isSpinning && (
                      <div className="absolute -right-6 sm:-right-8 md:-right-10">
                        <div className="film-reel w-14 h-14 sm:w-16 sm:h-16 md:w-18 md:h-18 film-reel-spinning border-3 border-amber-400 shadow-lg" />
                      </div>
                    )}
                  </div>
                  
                  {/* Camera Text - Removed for cleaner look */}
                </div>
              </div>
            </div>

            {/* Spin Button */}
            <Button 
              onClick={handleSpin}
              disabled={isSpinning}
              className="retro-button px-6 sm:px-8 py-2 sm:py-3 text-base sm:text-lg w-full sm:w-auto"
            >
              {isSpinning ? 'Spinning...' : hasSpun ? 'Re-spin the Roll' : 'Spin the Roll'}
            </Button>
          </div>

          {/* Results Section */}
          {isLoading && (
            <div className="fade-in" data-loading-section>
              <Card className="vintage-card">
                <CardContent className="p-8">
                  <div className="flex flex-col items-center justify-center py-12">
                    <div className="film-reel w-16 h-16 film-reel-spinning mb-6" />
                    <p className="text-lg font-medium text-muted-foreground">Loading your movie...</p>
                    <p className="text-sm text-muted-foreground mt-2">Finding the perfect recommendation</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
          {currentResult && !isLoading && (
            <div className="fade-in">
              <Card className="vintage-card">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="text-xl">
                      {'title' in currentResult ? currentResult.title : currentResult.name}
                    </span>
                    <div className="flex items-center gap-2">
                      {renderStars(currentResult.rating)}
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Poster */}
                    <div className="relative mx-auto md:mx-0 max-w-xs md:max-w-full">
                      {currentResult.posterPath ? (
                        <img
                          src={currentResult.posterPath}
                          alt={'title' in currentResult ? currentResult.title : currentResult.name}
                          className="w-full h-auto rounded-lg vintage-border"
                        />
                      ) : (
                        <div className="w-full h-64 bg-muted rounded-lg vintage-border flex items-center justify-center">
                          <Film className="w-12 h-12 text-muted-foreground" />
                        </div>
                      )}
                      <div className="absolute top-2 right-2 flex gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={handleAddToWatchlist}
                          className="bg-background/80 backdrop-blur-sm"
                        >
                          {isInWatchlist ? (
                            <BookmarkCheck className="w-4 h-4 text-green-500" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={handleLike}
                          className="bg-background/80 backdrop-blur-sm"
                        >
                          <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-blue-500 text-blue-500' : ''}`} />
                        </Button>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-semibold mb-2">Details</h3>
                        <div className="flex items-center gap-4 text-sm text-muted-foreground">
                          <span>{currentResult.year}</span>
                          <span>•</span>
                          <span className="capitalize">{currentResult.type}</span>
                          {'runtime' in currentResult && currentResult.runtime && (
                            <>
                              <span>•</span>
                              <span>{currentResult.runtime} min</span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {currentResult.genres && currentResult.genres.map((genre) => (
                            <Badge key={genre} variant="secondary" className="text-xs">
                              {genre}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div>
                        <h3 className="font-semibold mb-2">Synopsis</h3>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {renderOverview(currentResult.overview, currentResult.id)}
                        </p>
                      </div>

                      {/* Google Search */}
                      <div>
                        <h3 className="font-semibold mb-2 flex items-center gap-2">
                          <ExternalLink className="w-4 h-4" />
                          Find Online
                        </h3>
                        <a
                          href={`https://www.google.com/search?q=${encodeURIComponent(('title' in currentResult ? currentResult.title : currentResult.name) + ' streaming online')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-primary text-primary-foreground hover:bg-primary/90 rounded-md transition-colors"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Search on Google
                        </a>
                      </div>

                      {/* Social Stats */}
                      <div className="flex items-center gap-4 pt-2 border-t border-border/50">
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Heart className="w-4 h-4" />
                          <span>{currentResult.voteCount} votes</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 bg-card/50 backdrop-blur-sm mt-16">
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-sm text-muted-foreground">
            <p>© 2025 MovieRoll. Discover films the unique way.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}