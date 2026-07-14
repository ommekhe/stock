import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const targetId = params.id;

  try {
    const body = await req.json();
    const { targetType } = body; // "TRADER", "ASSET", "CLUB"

    if (targetType !== 'TRADER' && targetType !== 'ASSET' && targetType !== 'CLUB') {
      return NextResponse.json({ error: 'Invalid target type' }, { status: 400 });
    }

    const existingFollow = await prisma.communityFollow.findUnique({
      where: {
        followerId_targetId_targetType: {
          followerId: currentUser.userId,
          targetId,
          targetType
        }
      }
    });

    let followed = false;

    if (existingFollow) {
      // Unfollow
      await prisma.communityFollow.delete({
        where: {
          followerId_targetId_targetType: {
            followerId: currentUser.userId,
            targetId,
            targetType
          }
        }
      });
      followed = false;
    } else {
      // Follow
      await prisma.communityFollow.create({
        data: {
          followerId: currentUser.userId,
          targetId,
          targetType
        }
      });
      followed = true;
    }

    return NextResponse.json({ followed });
  } catch (error: any) {
    console.error('Error toggling follow relationship:', error);
    return NextResponse.json({ error: 'Server error processing follow request' }, { status: 500 });
  }
}
