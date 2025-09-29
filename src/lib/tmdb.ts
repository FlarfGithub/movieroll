// Import the MovieDBService from our new implementation
import { movieDB } from './moviedb'

// Re-export the original interfaces for compatibility
interface TMDbMovie {
  id: number
  title: string
  original_title: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  release_date: string
  vote_average: number
  vote_count: number
  popularity: number
  adult: boolean
  genre_ids: number[]
  runtime?: number
  status?: string
  tagline?: string
}

interface TMDbTVShow {
  id: number
  name: string
  original_name: string
  overview: string
  poster_path: string | null
  backdrop_path: string | null
  first_air_date: string
  last_air_date?: string
  vote_average: number
  vote_count: number
  popularity: number
  adult: boolean
  genre_ids: number[]
  episode_run_time?: number[]
  number_of_seasons?: number
  number_of_episodes?: number
  status?: string
  tagline?: string
}

interface TMDbGenre {
  id: number
  name: string
}

interface TMDbResponse<T> {
  page: number
  results: T[]
  total_pages: number
  total_results: number
}

interface TMDbWatchProvider {
  provider_id: number
  provider_name: string
  logo_path: string | null
}

interface TMDbWatchProviders {
  results: {
    [key: string]: {
      link?: string
      flatrate?: TMDbWatchProvider[]
      buy?: TMDbWatchProvider[]
      rent?: TMDbWatchProvider[]
    }
  }
}

// Create a wrapper class that uses our new movieDB service
class TMDbService {
  private imageBaseUrl: string

  constructor() {
    this.imageBaseUrl = 'https://image.tmdb.org/t/p'
  }

  async getGenres(): Promise<TMDbGenre[]> {
    return await movieDB.getGenres();
  }

  async getPopularMovies(page: number = 1, minRating: number = 7): Promise<TMDbMovie[]> {
    return await movieDB.getPopularMovies(page);
  }

  async getTopRatedMovies(page: number = 1): Promise<TMDbMovie[]> {
    return await movieDB.getTopRatedMovies(page);
  }

  async getPopularTVShows(page: number = 1, minRating: number = 7): Promise<TMDbTVShow[]> {
    return await movieDB.getPopularTVShows(page);
  }

  async getTopRatedTVShows(page: number = 1): Promise<TMDbTVShow[]> {
    return await movieDB.getTopRatedTVShows(page);
  }

  async getMovieById(id: number): Promise<TMDbMovie> {
    const movie = await movieDB.getMovieById(id);
    if (!movie) {
      throw new Error(`Movie with ID ${id} not found`);
    }
    return movie;
  }

  async getTVShowById(id: number): Promise<TMDbTVShow> {
    const tvShow = await movieDB.getTVShowById(id);
    if (!tvShow) {
      throw new Error(`TV Show with ID ${id} not found`);
    }
    return tvShow;
  }

  async getMoviesByGenre(genreId: number, page: number = 1, minRating: number = 6): Promise<TMDbMovie[]> {
    // Filter movies by genre from popular movies
    const movies = await this.getPopularMovies(page);
    return movies.filter(movie => 
      movie.genre_ids.includes(genreId) && movie.vote_average >= minRating
    );
  }

  async getTVShowsByGenre(genreId: number, page: number = 1, minRating: number = 6): Promise<TMDbTVShow[]> {
    // Filter TV shows by genre from popular TV shows
    const tvShows = await this.getPopularTVShows(page);
    return tvShows.filter(show => 
      show.genre_ids.includes(genreId) && show.vote_average >= minRating
    );
  }

  async getMoviesByYear(year: number, page: number = 1): Promise<TMDbMovie[]> {
    // Filter movies by year from popular movies
    const movies = await this.getPopularMovies(page);
    return movies.filter(movie => {
      const movieYear = movie.release_date ? new Date(movie.release_date).getFullYear() : null;
      return movieYear === year;
    });
  }

  async getTVShowsByYear(year: number, page: number = 1): Promise<TMDbTVShow[]> {
    // Filter TV shows by year from popular TV shows
    const tvShows = await this.getPopularTVShows(page);
    return tvShows.filter(show => {
      const showYear = show.first_air_date ? new Date(show.first_air_date).getFullYear() : null;
      return showYear === year;
    });
  }

  async getRandomMovie(filters: {
    genreId?: number
    year?: number
    minRating?: number
  } = {}): Promise<TMDbMovie> {
    let movies: TMDbMovie[] = [];

    if (filters.genreId) {
      movies = await this.getMoviesByGenre(filters.genreId, 1, filters.minRating || 6);
    } else if (filters.year) {
      movies = await this.getMoviesByYear(filters.year, 1);
    } else {
      movies = await this.getPopularMovies(1, filters.minRating || 7);
    }

    if (movies.length === 0) {
      // Fallback to popular movies if no results found
      movies = await this.getPopularMovies(1, 6);
    }

    return movies[Math.floor(Math.random() * movies.length)];
  }

  async getRandomTVShow(filters: {
    genreId?: number
    year?: number
    minRating?: number
  } = {}): Promise<TMDbTVShow> {
    let shows: TMDbTVShow[] = [];

    if (filters.genreId) {
      shows = await this.getTVShowsByGenre(filters.genreId, 1, filters.minRating || 6);
    } else if (filters.year) {
      shows = await this.getTVShowsByYear(filters.year, 1);
    } else {
      shows = await this.getPopularTVShows(1, filters.minRating || 7);
    }

    if (shows.length === 0) {
      // Fallback to popular TV shows if no results found
      shows = await this.getPopularTVShows(1, 6);
    }

    return shows[Math.floor(Math.random() * shows.length)];
  }

  async getMovieWatchProviders(movieId: number): Promise<TMDbWatchProviders> {
    // Return empty watch providers since we don't have this data
    return { results: {} };
  }

  async getTVShowWatchProviders(tvId: number): Promise<TMDbWatchProviders> {
    // Return empty watch providers since we don't have this data
    return { results: {} };
  }

  getImageUrl(path: string | null, size: 'w92' | 'w154' | 'w185' | 'w342' | 'w500' | 'w780' | 'original' = 'w500'): string {
    if (!path) return '/placeholder-poster.jpg';
    
    // If it's a custom path (from our scraper)
    if (path.startsWith('/custom_')) {
      return path.replace('/custom_poster/', '').replace('/custom_backdrop/', '');
    }
    
    // Otherwise use the original TMDB path format
    return `${this.imageBaseUrl}/${size}${path}`;
  }

  // Search functionality
  async searchMovies(query: string, page: number = 1): Promise<TMDbMovie[]> {
    // We don't have a search API, so just return popular movies
    // In a real implementation, you would implement a search function in moviedb.ts
    return this.getPopularMovies(page);
  }

  async searchTVShows(query: string, page: number = 1): Promise<TMDbTVShow[]> {
    // We don't have a search API, so just return popular TV shows
    // In a real implementation, you would implement a search function in moviedb.ts
    return this.getPopularTVShows(page);
  }
}

// Export a singleton instance
export const tmdb = new TMDbService();
export type { TMDbMovie, TMDbTVShow, TMDbGenre, TMDbWatchProvider }