import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const postId = params.id;

  try {
    const comments = await prisma.communityComment.findMany({
      where: { postId },
      include: {
        user: {
          include: {
            profile: true
          }
        },
        likes: {
          select: {
            userId: true
          }
        }
      },
      orderBy: [
        { isPinned: 'desc' },
        { createdAt: 'asc' }
      ]
    });

    const mappedComments = comments.map((c: any) => ({
      id: c.id,
      postId: c.postId,
      userId: c.userId,
      parentId: c.parentId,
      content: c.content,
      isPinned: c.isPinned,
      likesCount: c.likesCount,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      user: {
        id: c.user.id,
        username: c.user.profile?.username || 'Trader',
        avatar: c.user.profile?.avatar || '/avatars/default.png',
        level: c.user.profile?.level || 1,
        rank: c.user.profile?.rank || 'Bronze V',
        isPremium: c.user.profile?.isPremium || false
      },
      likes: c.likes
    }));

    return NextResponse.json(mappedComments);
  } catch (error) {
    console.error('Error fetching comments:', error);
    return NextResponse.json({ error: 'Server error retrieving comments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const postId = params.id;

  try {
    const body = await req.json();
    const { content, parentId } = body;

    if (!content) {
      return NextResponse.json({ error: 'Comment content cannot be empty' }, { status: 400 });
    }

    const post = await prisma.communityPost.findUnique({ where: { id: postId } });
    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    const comment = await prisma.$transaction(async (tx) => {
      // Create comment
      const newComment = await tx.communityComment.create({
        data: {
          postId,
          userId: currentUser.userId,
          parentId: parentId || null,
          content
        },
        include: {
          user: {
            include: {
              profile: true
            }
          },
          likes: {
            select: {
              userId: true
            }
          }
        }
      });

      // Increment comments count on post
      await tx.communityPost.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } }
      });

      // Award reputation point for engagement (+1 point)
      await tx.communityReputation.upsert({
        where: { userId: currentUser.userId },
        create: {
          userId: currentUser.userId,
          score: 101
        },
        update: {
          score: { increment: 1 }
        }
      });

      return newComment;
    });

    const mappedComment = {
      id: comment.id,
      postId: comment.postId,
      userId: comment.userId,
      parentId: comment.parentId,
      content: comment.content,
      isPinned: comment.isPinned,
      likesCount: comment.likesCount,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
      user: {
        id: comment.user.id,
        username: comment.user.profile?.username || 'Trader',
        avatar: comment.user.profile?.avatar || '/avatars/default.png',
        level: comment.user.profile?.level || 1,
        rank: comment.user.profile?.rank || 'Bronze V',
        isPremium: comment.user.profile?.isPremium || false
      },
      likes: comment.likes
    };

    return NextResponse.json(mappedComment);
  } catch (error: any) {
    console.error('Error adding comment:', error);
    return NextResponse.json({ error: 'Server error adding comment' }, { status: 500 });
  }
}
