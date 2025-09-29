import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions)
    
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if watchlist item exists
    const watchlistItem = await prisma.watchlistItem.findUnique({
      where: { id: params.id },
    })

    if (!watchlistItem) {
      return NextResponse.json({ error: 'Watchlist item not found' }, { status: 404 })
    }

    // Check if user already liked this watchlist item
    const existingLike = await prisma.like.findFirst({
      where: {
        userId: session.user.id,
        watchlistItemId: params.id,
      },
    })

    if (existingLike) {
      // Unlike
      await prisma.like.delete({
        where: { id: existingLike.id },
      })

      return NextResponse.json({
        message: 'Watchlist item unliked successfully',
        liked: false,
      })
    } else {
      // Like
      await prisma.like.create({
        data: {
          userId: session.user.id,
          watchlistItemId: params.id,
        },
      })

      return NextResponse.json({
        message: 'Watchlist item liked successfully',
        liked: true,
      })
    }
  } catch (error) {
    console.error('Error liking watchlist item:', error)
    return NextResponse.json(
      { error: 'Failed to like watchlist item' },
      { status: 500 }
    )
  }
}