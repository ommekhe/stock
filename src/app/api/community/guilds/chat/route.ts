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
    const clubId = searchParams.get('clubId');

    if (!clubId) {
      return NextResponse.json({ error: 'Guild ID is required.' }, { status: 400 });
    }

    // Verify user membership in this club
    const membership = await prisma.communityClubMember.findUnique({
      where: {
        clubId_userId: { clubId, userId }
      }
    });

    if (!membership) {
      return NextResponse.json({ error: 'Access denied: You are not a member of this guild.' }, { status: 403 });
    }

    // Fetch guild chat messages
    const messages = await prisma.communityClubMessage.findMany({
      where: { clubId },
      include: {
        sender: {
          include: { profile: true }
        }
      },
      orderBy: {
        createdAt: 'asc'
      }
    });

    return NextResponse.json({
      success: true,
      messages: messages.map(m => ({
        id: m.id,
        content: m.content,
        isPinned: m.isPinned,
        sharedAssetId: m.sharedAssetId,
        sharedTradeId: m.sharedTradeId,
        createdAt: m.createdAt,
        sender: {
          userId: m.sender.id,
          username: m.sender.profile?.username || 'Unknown',
          avatar: m.sender.profile?.avatar || '/avatars/default.png',
          isPremium: m.sender.profile?.isPremium || false,
          equippedFrame: m.sender.profile?.equippedFrame || 'default',
          equippedBackground: m.sender.profile?.equippedBackground || 'default',
          equippedColor: m.sender.profile?.equippedColor || 'default',
          equippedBadge: m.sender.profile?.equippedBadge || 'default',
          equippedEffect: m.sender.profile?.equippedEffect || 'default',
          equippedTheme: m.sender.profile?.equippedTheme || 'default'
        }
      }))
    });
  } catch (error: any) {
    console.error('Fetch guild chat error:', error);
    return NextResponse.json({ error: 'Server error retrieving guild chat' }, { status: 500 });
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
    const { clubId, content, sharedAssetId, sharedTradeId, action, messageId } = body;

    if (!clubId) {
      return NextResponse.json({ error: 'Guild ID is required.' }, { status: 400 });
    }

    const membership = await prisma.communityClubMember.findUnique({
      where: {
        clubId_userId: { clubId, userId }
      }
    });

    if (!membership) {
      return NextResponse.json({ error: 'Access denied: You are not a member of this guild.' }, { status: 403 });
    }

    if (action === 'PIN_MESSAGE') {
      if (!messageId) {
        return NextResponse.json({ error: 'Message ID is required.' }, { status: 400 });
      }

      if (membership.role !== 'OWNER' && membership.role !== 'MODERATOR') {
        return NextResponse.json({ error: 'Only owners and officers can pin messages.' }, { status: 403 });
      }

      const msg = await prisma.communityClubMessage.findUnique({ where: { id: messageId } });
      if (!msg || msg.clubId !== clubId) {
        return NextResponse.json({ error: 'Message not found.' }, { status: 404 });
      }

      const updated = await prisma.communityClubMessage.update({
        where: { id: messageId },
        data: { isPinned: !msg.isPinned }
      });

      return NextResponse.json({ success: true, message: updated });
    }

    if (!content && !sharedAssetId && !sharedTradeId) {
      return NextResponse.json({ error: 'Message content cannot be empty.' }, { status: 400 });
    }

    // Insert new message
    const msg = await prisma.communityClubMessage.create({
      data: {
        clubId,
        senderId: userId,
        content: content || '',
        sharedAssetId,
        sharedTradeId
      },
      include: {
        sender: {
          include: { profile: true }
        }
      }
    });

    return NextResponse.json({
      success: true,
      message: {
        id: msg.id,
        content: msg.content,
        isPinned: msg.isPinned,
        sharedAssetId: msg.sharedAssetId,
        sharedTradeId: msg.sharedTradeId,
        createdAt: msg.createdAt,
        sender: {
          userId: msg.sender.id,
          username: msg.sender.profile?.username || 'Unknown',
          avatar: msg.sender.profile?.avatar || '/avatars/default.png',
          isPremium: msg.sender.profile?.isPremium || false,
          equippedFrame: msg.sender.profile?.equippedFrame || 'default',
          equippedBackground: msg.sender.profile?.equippedBackground || 'default',
          equippedColor: msg.sender.profile?.equippedColor || 'default',
          equippedBadge: msg.sender.profile?.equippedBadge || 'default',
          equippedEffect: msg.sender.profile?.equippedEffect || 'default',
          equippedTheme: msg.sender.profile?.equippedTheme || 'default'
        }
      }
    });
  } catch (error: any) {
    console.error('Send guild message error:', error);
    return NextResponse.json({ error: 'Server error sending message' }, { status: 500 });
  }
}
