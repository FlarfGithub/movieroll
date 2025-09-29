import { NextRequest, NextResponse } from 'next/server'
import { movieService } from '@/lib/movie-service'

interface FeedItem {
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
  createdAt: Date
  likeCount: number
}

export async function GET(request: NextRequest) {
  try {
    // Get recent rolls
    const recentRolls = await movieService.getRecentRolls(50)
    
    // Get recent watchlist items (simulate for now - in real app this would be a separate query)
    const recentWatchlist = await movieService.getUserWatchlist('') // This would need to be modified to get recent across all users

    // Format rolls for feed
    const rollItems: FeedItem[] = recentRolls.map((roll) => {
      const isMovie = roll.movie !== null
      const baseItem = isMovie ? roll.movie : roll.tvSeries!
      
      return {
        id: roll.id,
        type: 'roll' as const,
        userId: roll.user.id,
        username: roll.user.username,
        userAvatar: roll.user.avatar,
        userName: roll.user.name,
        movieId: roll.movieId || undefined,
        tvSeriesId: roll.tvSeriesId || undefined,
        title: isMovie ? baseItem.title : baseItem.name,
        posterPath: baseItem.posterPath || '',
        rating: roll.rating,
        year: isMovie 
          ? baseItem.releaseDate ? new Date(baseItem.releaseDate).getFullYear() : null
          : baseItem.firstAirDate ? new Date(baseItem.firstAirDate).getFullYear() : null,
        overview: baseItem.overview,
        contentType: isMovie ? 'movie' : 'tv',
        createdAt: roll.spunAt,
        likeCount: roll.likes.length,
      }
    })

    // For now, we'll just return rolls as watchlist functionality would need additional implementation
    const feedItems = [...rollItems]

    // Sort by creation date (newest first)
    feedItems.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())

    // Take only the most recent 50 items
    const limitedFeedItems = feedItems.slice(0, 50)

    return NextResponse.json(limitedFeedItems)
  } catch (error) {
    console.error('Error fetching feed:', error)
    return NextResponse.json(
      { error: 'Failed to fetch feed' },
      { status: 500 }
    )
  }
}