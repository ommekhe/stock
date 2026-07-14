import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, FollowTargetType } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { targetUserId } = await req.json();

    if (!targetUserId || targetUserId === payload.userId) {
      return NextResponse.json({ error: 'Invalid target user' }, { status: 400 });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId }
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'Trader not found' }, { status: 404 });
    }

    // Toggle follow relationship in CommunityFollow table
    const existingFollow = await prisma.communityFollow.findUnique({
      where: {
        followerId_targetId_targetType: {
          followerId: payload.userId,
          targetId: targetUserId,
          targetType: FollowTargetType.TRADER
        }
      }
    });

    let following = false;

    if (existingFollow) {
      await prisma.communityFollow.delete({
        where: {
          followerId_targetId_targetType: {
            followerId: payload.userId,
            targetId: targetUserId,
            targetType: FollowTargetType.TRADER
          }
        }
      });
    } else {
      await prisma.communityFollow.create({
        data: {
          followerId: payload.userId,
          targetId: targetUserId,
          targetType: FollowTargetType.TRADER
        }
      });
      following = true;
    }

    return NextResponse.json({
      success: true,
      following,
      message: following ? 'Now following trader' : 'Unfollowed trader'
    });
  } catch (error: any) {
    console.error('Follow error:', error);
    return NextResponse.json({ error: 'Server error processing follow' }, { status: 500 });
  }
}
