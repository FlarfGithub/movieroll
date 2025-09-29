import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { movieService } from '@/lib/movie-service'
import { tmdb } from '@/lib/tmdb'

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const watchlist = await movieService.getUserWatchlist(session.user.id)

    // Format the response
    const formattedWatchlist = watchlist.map((item) => {
      const isMovie = item.movie !== null
      const baseItem = isMovie ? item.movie : item.tvSeries!
      
      return {
        id: item.id,
        userId: item.userId,
        movieId: item.movieId,
        tvSeriesId: item.tvSeriesId,
        addedAt: item.addedAt,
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
        isLiked: item.likes.some(like => like.userId === session.user.id),
      }
    })

    return NextResponse.json(formattedWatchlist)
  } catch (error) {
    console.error('Error fetching watchlist:', error)
    return NextResponse.json(
      { error: 'Failed to fetch watchlist' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { tmdbId, type } = await request.json()

    if (!tmdbId || !type) {
      return NextResponse.json(
        { error: 'tmdbId and type are required' },
        { status: 400 }
      )
    }

    let movieId: string | undefined
    let tvSeriesId: string | undefined

    if (type === 'movie') {
      // Fetch movie from TMDb
      const tmdbMovie = await tmdb.getMovieById(tmdbId)
      
      // Ensure movie exists in database
      const movie = await movieService.ensureMovieExists(tmdbMovie)
      movieId = movie.id
    } else if (type === 'tv') {
      // Fetch TV series from TMDb
      const tmdbTVShow = await tmdb.getTVShowById(tmdbId)
      
      // Ensure TV series exists in database
      const tvSeries = await movieService.ensureTVSeriesExists(tmdbTVShow)
      tvSeriesId = tvSeries.id
    } else {
      return NextResponse.json(
        { error: 'Invalid type. Must be "movie" or "tv"' },
        { status: 400 }
      )
    }

    // Add to watchlist
    const watchlistItem = await movieService.addToWatchlist(
      session.user.id,
      movieId,
      tvSeriesId
    )

    return NextResponse.json({
      message: 'Added to watchlist successfully',
      item: watchlistItem,
    })
  } catch (error) {
    console.error('Error adding to watchlist:', error)
    
    if (error instanceof Error) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to add to watchlist' },
      { status: 500 }
    )
  }
}