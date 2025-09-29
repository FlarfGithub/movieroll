import { NextRequest, NextResponse } from 'next/server'
import { movieDB } from '@/lib/moviedb'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    
    const genreId = searchParams.get('genreId') ? parseInt(searchParams.get('genreId')!) : undefined
    const year = searchParams.get('year') ? parseInt(searchParams.get('year')!) : undefined
    const minRatingParam = searchParams.get('minRating')
    const minRating = minRatingParam && minRatingParam !== 'none' ? parseFloat(minRatingParam) : undefined

    const tvShow = await movieDB.getRandomTVShow({
      genreId,
      year,
      minRating,
    })

    // Get watch providers from TV show data
    const watchProviders = tvShow.watch_providers || [];

    // Format response
    const response = {
      id: tvShow.id,
      name: tvShow.name,
      originalName: tvShow.original_name,
      overview: tvShow.overview,
      posterPath: tvShow.poster_path && tvShow.poster_path !== 'N/A' ? 
        tvShow.poster_path.startsWith('/custom_poster/') ? 
          decodeURIComponent(tvShow.poster_path.replace('/custom_poster/', '')) : 
          tvShow.poster_path.startsWith('http') ? tvShow.poster_path : 
          tvShow.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w500${tvShow.poster_path}` :
          `https://image.tmdb.org/t/p/w500${tvShow.poster_path}` : 
        null,
      backdropPath: tmdb.getImageUrl(tvShow.backdrop_path, 'original'),
      firstAirDate: tvShow.first_air_date ? new Date(tvShow.first_air_date) : null,
      lastAirDate: tvShow.last_air_date ? new Date(tvShow.last_air_date) : null,
      year: tvShow.first_air_date ? new Date(tvShow.first_air_date).getFullYear() : null,
      voteAverage: tvShow.vote_average,
      voteCount: tvShow.vote_count,
      popularity: tvShow.popularity,
      adult: tvShow.adult,
      genreIds: tvShow.genre_ids,
      numberOfSeasons: tvShow.number_of_seasons,
      numberOfEpisodes: tvShow.number_of_episodes,
      status: tvShow.status,
      tagline: tvShow.tagline,
      streamingProviders: watchProviders.map(provider => ({
        name: provider.provider_name,
        logoPath: provider.logo_path,
        link: provider.link || null,
      })) || [],
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error('Error fetching random TV show:', error)
    return NextResponse.json(
      { error: 'Failed to fetch random TV show' },
      { status: 500 }
    )
  }
}