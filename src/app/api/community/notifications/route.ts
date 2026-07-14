import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const notifications = [
      {
        id: 'notif-1',
        type: 'SYSTEM',
        title: 'Platform Reputation Unlocked',
        content: 'Congratulations! You have unlocked the "Elite Trader" community reputation badge.',
        timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
        read: false
      },
      {
        id: 'notif-2',
        type: 'LIKE',
        title: 'Post Liked',
        content: '@MarketMaker liked your prediction analysis.',
        timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        read: false
      },
      {
        id: 'notif-3',
        type: 'REPLY',
        title: 'New Reply Received',
        content: '@admin commented on your trade journal: "Good spread entry point."',
        timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
        read: true
      },
      {
        id: 'notif-4',
        type: 'FOLLOW',
        title: 'New Follower',
        content: '@marketmaker started following your trading signals.',
        timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        read: true
      }
    ];

    // Let's add notification for any resolved predictions of this user
    const resolvedPosts = await prisma.communityPost.findMany({
      where: {
        userId: currentUser.userId,
        type: 'PREDICTION',
        predictionData: { isResolved: true }
      },
      include: { predictionData: true },
      take: 2,
      orderBy: { createdAt: 'desc' }
    });

    resolvedPosts.forEach((post, index) => {
      const pred = post.predictionData;
      if (pred) {
        notifications.unshift({
          id: `notif-pred-${index}`,
          type: 'PREDICTION',
          title: 'Prediction Resolved',
          content: `Your price prediction has resolved: ${pred.isCorrect ? 'CORRECT (Received 300 VC + 150 XP)' : 'INCORRECT'}`,
          timestamp: pred.createdAt.toISOString(),
          read: false
        });
      }
    });

    return NextResponse.json(notifications);
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return NextResponse.json({ error: 'Server error retrieving notifications' }, { status: 500 });
  }
}
