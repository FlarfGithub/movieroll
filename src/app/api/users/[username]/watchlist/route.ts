import { NextRequest, NextResponse } from 'next/server'
import { getUserByUsername } from '@/lib/auth'
import { movieService } from '@/lib/movie-service'

export async function GET(
  request: NextRequest,
  { params }: { params: { username: string } }
) {
  try {
    const user = await getUserByUsername(params.username)

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    if (!user.isActive || user.isBanned) {
      return NextResponse.json(
        { error: 'User account is inactive or banned' },
        { status: 403 }
      )
    }

    const watchlist = await movieService.getUserWatchlist(user.id)

    // Format the response for public viewing
    const formattedWatchlist = watchlist.map((item) => {
      const isMovie = item.movie !== null
      const baseItem = isMovie ? item.movie : item.tvSeries!
      
      return {
        id: item.id,
        title: isMovie ? baseItem.title : baseItem.name,
        originalTitle: isMovie ? baseItem.originalTitle : baseItem.originalName,
        overview: baseItem.overview,
        posterPath: baseItem.posterPath,
        backdropPath: baseItem.backdropPath,
        releaseDate: isMovie ? baseItem.releaseDate : baseItem.firstAirDate,
        voteAverage: baseItem.voteAverage,
        voteCount: baseItem.voteCount,
        popularity: baseItem.popularity,
        adult: baseItem.adult,
        runtime: isMovie ? baseItem.runtime : baseItem.episodeRunTime?.[0],
        status: baseItem.status,
        tagline: baseItem.tagline,
        type: isMovie ? 'movie' : 'tv',
        year: isMovie 
          ? baseItem.releaseDate ? new Date(baseItem.releaseDate).getFullYear() : null
          : baseItem.firstAirDate ? new Date(baseItem.firstAirDate).getFullYear() : null,
        likeCount: item.likes.length,
        isLiked: false, // Always false for public view
        addedAt: item.addedAt.toISOString(),
      }
    })

    return NextResponse.json(formattedWatchlist)
  } catch (error) {
    console.error('Error fetching user watchlist:', error)
    return NextResponse.json(
      { error: 'Failed to fetch user watchlist' },
      { status: 500 }
    )
  }
}