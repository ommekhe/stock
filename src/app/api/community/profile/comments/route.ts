import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const comments = await prisma.profileComment.findMany({
      where: { profileId: userId },
      include: {
        author: {
          include: {
            profile: true
          }
        }
      },
      orderBy: [
        { isPinned: 'desc' },
        { createdAt: 'desc' }
      ]
    });

    return NextResponse.json({
      success: true,
      comments: comments.map(c => ({
        id: c.id,
        profileId: c.profileId,
        authorId: c.authorId,
        content: c.content,
        isPinned: c.isPinned,
        createdAt: c.createdAt.toISOString(),
        author: {
          username: c.author.profile?.username || 'Trader',
          avatar: c.author.profile?.avatar || '/avatars/default.png',
          equippedFrame: c.author.profile?.equippedFrame || 'default',
          equippedColor: c.author.profile?.equippedColor || 'default',
          equippedBadge: c.author.profile?.equippedBadge || 'default',
          title: c.author.profile?.title || 'Investor',
          level: c.author.profile?.level || 1
        }
      }))
    });
  } catch (error: any) {
    console.error('Fetch profile comments error:', error);
    return NextResponse.json({ error: 'Server error retrieving comments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { targetUserId, content } = body;

    if (!targetUserId || !content?.trim()) {
      return NextResponse.json({ error: 'Invalid comment parameters' }, { status: 400 });
    }

    const newComment = await prisma.profileComment.create({
      data: {
        profileId: targetUserId,
        authorId: session.userId,
        content: content.trim()
      },
      include: {
        author: {
          include: {
            profile: true
          }
        }
      }
    });

    return NextResponse.json({
      success: true,
      comment: {
        id: newComment.id,
        profileId: newComment.profileId,
        authorId: newComment.authorId,
        content: newComment.content,
        isPinned: newComment.isPinned,
        createdAt: newComment.createdAt.toISOString(),
        author: {
          username: newComment.author.profile?.username || 'Trader',
          avatar: newComment.author.profile?.avatar || '/avatars/default.png',
          equippedFrame: newComment.author.profile?.equippedFrame || 'default',
          equippedColor: newComment.author.profile?.equippedColor || 'default',
          equippedBadge: newComment.author.profile?.equippedBadge || 'default',
          title: newComment.author.profile?.title || 'Investor',
          level: newComment.author.profile?.level || 1
        }
      }
    });
  } catch (error: any) {
    console.error('Post profile comment error:', error);
    return NextResponse.json({ error: 'Server error saving comment' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const commentId = searchParams.get('id');

    if (!commentId) {
      return NextResponse.json({ error: 'Comment ID is required' }, { status: 400 });
    }

    const comment = await prisma.profileComment.findUnique({
      where: { id: commentId }
    });

    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    // Owner of the profile or author of the comment can delete
    if (comment.authorId !== session.userId && comment.profileId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.profileComment.delete({
      where: { id: commentId }
    });

    return NextResponse.json({ success: true, message: 'Comment deleted' });
  } catch (error: any) {
    console.error('Delete profile comment error:', error);
    return NextResponse.json({ error: 'Server error deleting comment' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { id, isPinned } = body;

    const comment = await prisma.profileComment.findUnique({
      where: { id }
    });

    if (!comment) {
      return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
    }

    // Only the target profile owner can pin comments left on their profile
    if (comment.profileId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.profileComment.update({
      where: { id },
      data: { isPinned: !!isPinned }
    });

    return NextResponse.json({ success: true, message: 'Comment pin status toggled' });
  } catch (error: any) {
    console.error('Toggle comment pin error:', error);
    return NextResponse.json({ error: 'Server error toggling pin status' }, { status: 500 });
  }
}
