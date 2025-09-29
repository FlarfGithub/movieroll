import { NextResponse } from 'next/server'
import { tmdb } from '@/lib/tmdb'

export async function GET() {
  try {
    const genres = await tmdb.getGenres()
    return NextResponse.json(genres)
  } catch (error) {
    console.error('Error fetching genres:', error)
    return NextResponse.json(
      { error: 'Failed to fetch genres' },
      { status: 500 }
    )
  }
}