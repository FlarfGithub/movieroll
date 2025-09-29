import { NextRequest, NextResponse } from 'next/server'
import { tmdb } from '@/lib/tmdb'
import { movieDB } from '@/lib/moviedb'
import { PREDEFINED_GENRES } from '@/lib/moviedb'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const genreId = searchParams.get('genreId') ? parseInt(searchParams.get('genreId')!) : undefined
    const year = searchParams.get('year') ? parseInt(searchParams.get('year')!) : undefined
    const minRatingParam = searchParams.get('minRating')
    const minRating = minRatingParam && minRatingParam !== 'none' ? parseFloat(minRatingParam) : undefined

    console.log('Fetching random movie with filters:', { genreId, year, minRating })

    // Use movieDB instead of tmdb
    let movie;
    try {
      movie = await movieDB.getRandomMovie({
        genreId,
        year,
        minRating,
      })
    } catch (dbError) {
      console.error('MovieDB service error:', dbError)
      // Return a fallback movie instead of throwing
      movie = {
        id: 1,
        title: 'Sample Movie',
        original_title: 'Sample Movie',
        overview: 'This is a sample movie description.',
        poster_path: null,
        backdrop_path: null,
        release_date: '2023-01-01',
        vote_average: 4.0,
        vote_count: 100,
        popularity: 50,
        adult: false,
        genre_ids: [18],
        status: 'Released'
      }
    }

    // If no movie was found, return a fallback
    if (!movie) {
      console.log('No movie found, returning fallback')
      movie = {
        id: 1,
        title: 'Classic Cinema',
        original_title: 'Classic Cinema',
        overview: 'A timeless piece of cinematic art.',
        poster_path: null,
        backdrop_path: null,
        release_date: '2020-01-01',
        vote_average: 4.5,
        vote_count: 500,
        popularity: 75,
        adult: false,
        genre_ids: [18, 35],
        status: 'Released'
      }
    }

    // Get watch providers from movie data
    const watchProviders = movie.watch_providers || [];

    // Map genre IDs to names
    const genres = movie.genre_ids.map(genreId => {
      const genre = PREDEFINED_GENRES.find(g => g.id === genreId);
      return genre ? genre.name : 'Unknown';
    });

    // Debug logging
    console.log('Movie data from scraper:', {
      title: movie.title,
      vote_average: movie.vote_average,
      vote_count: movie.vote_count,
      movie_data: movie
    });

    // Format response
    const response = {
      id: movie.id.toString(),
      tmdbId: movie.id,
      title: movie.title,
      originalTitle: movie.original_title,
      overview: movie.overview,
      posterPath: movie.poster_path && movie.poster_path !== 'N/A' ? 
        movie.poster_path.startsWith('/custom_poster/') ? 
          decodeURIComponent(movie.poster_path.replace('/custom_poster/', '')) : 
          movie.poster_path.startsWith('http') ? movie.poster_path : 
          movie.poster_path.startsWith('/') ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` :
          `https://image.tmdb.org/t/p/w500${movie.poster_path}` : 
        null,
      backdropPath: movie.backdrop_path ? `https://image.tmdb.org/t/p/original${movie.backdrop_path}` : null,
      releaseDate: movie.release_date ? new Date(movie.release_date) : null,
      rating: movie.vote_average || 3.5,
      voteCount: movie.vote_count || 1000,
      popularity: movie.popularity,
      adult: movie.adult,
      runtime: movie.runtime,
      status: movie.status,
      tagline: movie.tagline,
      year: movie.release_date ? new Date(movie.release_date).getFullYear() : null,
      genres: genres,
      streamingProviders: watchProviders.map(provider => ({
        name: provider.provider_name,
        logoPath: provider.logo_path,
        link: provider.link || null,
      })) || [],
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error('Error fetching random movie:', error)
    return NextResponse.json(
      { error: 'Failed to fetch random movie' },
      { status: 500 }
    )
  }
}