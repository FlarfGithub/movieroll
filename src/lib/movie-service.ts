import { db } from './db'
import { tmdb, TMDbMovie, TMDbTVShow } from './tmdb'

export class MovieService {
  async ensureMovieExists(tmdbMovie: TMDbMovie) {
    // Check if movie already exists
    let movie = await db.movie.findUnique({
      where: { tmdbId: tmdbMovie.id },
    })

    if (!movie) {
      // Create movie if it doesn't exist
      movie = await db.movie.create({
        data: {
          tmdbId: tmdbMovie.id,
          title: tmdbMovie.title,
          originalTitle: tmdbMovie.original_title,
          overview: tmdbMovie.overview,
          posterPath: tmdbMovie.poster_path,
          backdropPath: tmdbMovie.backdrop_path,
          releaseDate: tmdbMovie.release_date ? new Date(tmdbMovie.release_date) : null,
          voteAverage: tmdbMovie.vote_average,
          voteCount: tmdbMovie.vote_count,
          popularity: tmdbMovie.popularity,
          adult: tmdbMovie.adult,
          runtime: tmdbMovie.runtime,
          status: tmdbMovie.status,
          tagline: tmdbMovie.tagline,
        },
      })
    }

    return movie
  }

  async ensureTVSeriesExists(tmdbTVShow: TMDbTVShow) {
    // Check if TV series already exists
    let tvSeries = await db.tVSeries.findUnique({
      where: { tmdbId: tmdbTVShow.id },
    })

    if (!tvSeries) {
      // Create TV series if it doesn't exist
      tvSeries = await db.tVSeries.create({
        data: {
          tmdbId: tmdbTVShow.id,
          name: tmdbTVShow.name,
          originalName: tmdbTVShow.original_name,
          overview: tmdbTVShow.overview,
          posterPath: tmdbTVShow.poster_path,
          backdropPath: tmdbTVShow.backdrop_path,
          firstAirDate: tmdbTVShow.first_air_date ? new Date(tmdbTVShow.first_air_date) : null,
          lastAirDate: tmdbTVShow.last_air_date ? new Date(tmdbTVShow.last_air_date) : null,
          voteAverage: tmdbTVShow.vote_average,
          voteCount: tmdbTVShow.vote_count,
          popularity: tmdbTVShow.popularity,
          adult: tmdbTVShow.adult,
          episodeRunTime: tmdbTVShow.episode_run_time?.[0],
          numberOfSeasons: tmdbTVShow.number_of_seasons,
          numberOfEpisodes: tmdbTVShow.number_of_episodes,
          status: tmdbTVShow.status,
          tagline: tmdbTVShow.tagline,
        },
      })
    }

    return tvSeries
  }

  async getMovieById(id: string) {
    return db.movie.findUnique({
      where: { id },
      include: {
        genres: {
          include: {
            genre: true,
          },
        },
        streamingProviders: {
          include: {
            provider: true,
          },
        },
      },
    })
  }

  async getTVSeriesById(id: string) {
    return db.tVSeries.findUnique({
      where: { id },
      include: {
        genres: {
          include: {
            genre: true,
          },
        },
        streamingProviders: {
          include: {
            provider: true,
          },
        },
      },
    })
  }

  async addToWatchlist(userId: string, movieId?: string, tvSeriesId?: string) {
    if (!movieId && !tvSeriesId) {
      throw new Error('Either movieId or tvSeriesId is required')
    }

    // Check if already in watchlist
    const existingItem = await db.watchlistItem.findFirst({
      where: {
        userId,
        OR: [
          { movieId: movieId || undefined },
          { tvSeriesId: tvSeriesId || undefined },
        ],
      },
    })

    if (existingItem) {
      throw new Error('Item already in watchlist')
    }

    // Add to watchlist
    return db.watchlistItem.create({
      data: {
        userId,
        movieId: movieId || null,
        tvSeriesId: tvSeriesId || null,
      },
    })
  }

  async removeFromWatchlist(userId: string, watchlistItemId: string) {
    const item = await db.watchlistItem.findFirst({
      where: {
        id: watchlistItemId,
        userId,
      },
    })

    if (!item) {
      throw new Error('Watchlist item not found')
    }

    return db.watchlistItem.delete({
      where: {
        id: watchlistItemId,
      },
    })
  }

  async getUserWatchlist(userId: string) {
    return db.watchlistItem.findMany({
      where: {
        userId,
      },
      include: {
        movie: {
          include: {
            genres: {
              include: {
                genre: true,
              },
            },
            streamingProviders: {
              include: {
                provider: true,
              },
            },
          },
        },
        tvSeries: {
          include: {
            genres: {
              include: {
                genre: true,
              },
            },
            streamingProviders: {
              include: {
                provider: true,
              },
            },
          },
        },
        likes: {
          select: {
            id: true,
            userId: true,
          },
        },
      },
      orderBy: {
        addedAt: 'desc',
      },
    })
  }

  async createRoll(userId: string, movieId?: string, tvSeriesId?: string, data: {
    title: string
    posterPath?: string
    rating?: number
    year?: number
    genres?: string
    overview?: string
  }) {
    return db.roll.create({
      data: {
        userId,
        movieId: movieId || null,
        tvSeriesId: tvSeriesId || null,
        title: data.title,
        posterPath: data.posterPath,
        rating: data.rating,
        year: data.year,
        genres: data.genres,
        overview: data.overview,
      },
    })
  }

  async getUserRolls(userId: string, limit: number = 20) {
    return db.roll.findMany({
      where: {
        userId,
      },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            posterPath: true,
          },
        },
        tvSeries: {
          select: {
            id: true,
            name: true,
            posterPath: true,
          },
        },
        likes: {
          select: {
            id: true,
            userId: true,
          },
        },
      },
      orderBy: {
        spunAt: 'desc',
      },
      take: limit,
    })
  }

  async getRecentRolls(limit: number = 50) {
    return db.roll.findMany({
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        movie: {
          select: {
            id: true,
            title: true,
            posterPath: true,
          },
        },
        tvSeries: {
          select: {
            id: true,
            name: true,
            posterPath: true,
          },
        },
        likes: {
          select: {
            id: true,
            userId: true,
          },
        },
      },
      orderBy: {
        spunAt: 'desc',
      },
      take: limit,
    })
  }
}

export const movieService = new MovieService()