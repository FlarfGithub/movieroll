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
    
    if (!session?.user?.isAdmin) {
      return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 401 })
    }

    const { ban, reason } = await request.json()

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id: params.id },
    })

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Prevent banning admin users (optional safety measure)
    if (user.isAdmin) {
      return NextResponse.json({ error: 'Cannot ban admin users' }, { status: 400 })
    }

    // Update user status
    const updatedUser = await prisma.user.update({
      where: { id: params.id },
      data: {
        isBanned: ban,
        isActive: !ban,
        bannedReason: ban ? reason : null
      },
    })

    // Log the action
    await prisma.moderationLog.create({
      data: {
        adminId: session.user.id,
        userId: params.id,
        action: ban ? 'BAN_USER' : 'UNBAN_USER',
        entityType: 'user',
        entityId: params.id,
        reason: ban ? reason : 'User unbanned by admin',
      },
    })

    return NextResponse.json({
      message: ban ? 'User banned successfully' : 'User unbanned successfully',
      user: updatedUser,
    })
  } catch (error) {
    console.error('Error updating user status:', error)
    return NextResponse.json(
      { error: 'Failed to update user status' },
      { status: 500 }
    )
  }
}