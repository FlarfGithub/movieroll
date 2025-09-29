import { NextRequest, NextResponse } from 'next/server'
import { getUserByUsername } from '@/lib/auth'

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

    // Return public user information
    return NextResponse.json({
      id: user.id,
      username: user.username,
      name: user.name,
      bio: user.bio,
      avatar: user.avatar,
      createdAt: user.createdAt,
      isActive: user.isActive,
      isBanned: user.isBanned,
    })
  } catch (error) {
    console.error('Error fetching user profile:', error)
    return NextResponse.json(
      { error: 'Failed to fetch user profile' },
      { status: 500 }
    )
  }
}