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

    // Check if roll exists
    const roll = await prisma.roll.findUnique({
      where: { id: params.id },
    })

    if (!roll) {
      return NextResponse.json({ error: 'Roll not found' }, { status: 404 })
    }

    // Check if user already liked this roll
    const existingLike = await prisma.like.findFirst({
      where: {
        userId: session.user.id,
        rollId: params.id,
      },
    })

    if (existingLike) {
      // Unlike
      await prisma.like.delete({
        where: { id: existingLike.id },
      })

      return NextResponse.json({
        message: 'Roll unliked successfully',
        liked: false,
      })
    } else {
      // Like
      await prisma.like.create({
        data: {
          userId: session.user.id,
          rollId: params.id,
        },
      })

      return NextResponse.json({
        message: 'Roll liked successfully',
        liked: true,
      })
    }
  } catch (error) {
    console.error('Error liking roll:', error)
    return NextResponse.json(
      { error: 'Failed to like roll' },
      { status: 500 }
    )
  }
}