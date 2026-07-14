import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    const { searchParams } = new URL(req.url);
    const friendId = searchParams.get('friendId');

    if (!friendId) {
      return NextResponse.json({ error: 'Friend ID is required' }, { status: 400 });
    }

    // Retrieve private messages between user and friend
    const messages = await prisma.privateMessage.findMany({
      where: {
        OR: [
          { senderId: userId, receiverId: friendId },
          { senderId: friendId, receiverId: userId }
        ]
      },
      orderBy: {
        createdAt: 'asc'
      }
    });

    // Mark messages sent from friend to user as Read
    await prisma.privateMessage.updateMany({
      where: {
        senderId: friendId,
        receiverId: userId,
        isRead: false
      },
      data: {
        isRead: true
      }
    });

    return NextResponse.json({
      success: true,
      messages
    });
  } catch (error: any) {
    console.error('Fetch private chat error:', error);
    return NextResponse.json({ error: 'Server error retrieving messages' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;
    const body = await req.json();
    const { receiverId, content, mediaUrl, sharedAssetId, sharedTradeId, sharedProfileId } = body;

    if (!receiverId) {
      return NextResponse.json({ error: 'Receiver ID is required' }, { status: 400 });
    }

    if (!content && !mediaUrl && !sharedAssetId && !sharedTradeId && !sharedProfileId) {
      return NextResponse.json({ error: 'Message content cannot be empty' }, { status: 400 });
    }

    // Check block status
    const block = await prisma.blockedUser.findFirst({
      where: {
        OR: [
          { userId, blockedId: receiverId },
          { userId: receiverId, blockedId: userId }
        ]
      }
    });

    if (block) {
      return NextResponse.json({ error: 'Cannot send message to blocked users.' }, { status: 400 });
    }

    // Send private message
    const msg = await prisma.privateMessage.create({
      data: {
        senderId: userId,
        receiverId,
        content: content || '',
        mediaUrl,
        sharedAssetId,
        sharedTradeId,
        sharedProfileId
      }
    });

    const { advanceMissionProgress } = await import('@/lib/missions');
    await advanceMissionProgress(userId, 'MESSAGE', 1);

    return NextResponse.json({
      success: true,
      message: msg
    });
  } catch (error: any) {
    console.error('Send private message error:', error);
    return NextResponse.json({ error: 'Server error sending message' }, { status: 500 });
  }
}
