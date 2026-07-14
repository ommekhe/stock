import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const currentUser = getAuthenticatedUser(req);
  if (!currentUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const postId = params.id;

  try {
    const post = await prisma.communityPost.findUnique({
      where: { id: postId }
    });

    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }

    const existingLike = await prisma.communityLike.findUnique({
      where: {
        userId_postId: {
          userId: currentUser.userId,
          postId
        }
      }
    });

    let liked = false;
    let newLikesCount = post.likesCount;

    await prisma.$transaction(async (tx) => {
      if (existingLike) {
        // Unlike post
        await tx.communityLike.delete({
          where: {
            userId_postId: {
              userId: currentUser.userId,
              postId
            }
          }
        });
        liked = false;
        newLikesCount = Math.max(0, post.likesCount - 1);
      } else {
        // Like post
        await tx.communityLike.create({
          data: {
            userId: currentUser.userId,
            postId
          }
        });
        liked = true;
        newLikesCount = post.likesCount + 1;
      }

      await tx.communityPost.update({
        where: { id: postId },
        data: { likesCount: newLikesCount }
      });

      // Update post creator reputation score (+1 score per like)
      await tx.communityReputation.upsert({
        where: { userId: post.userId },
        create: {
          userId: post.userId,
          score: 100 + (liked ? 1 : 0)
        },
        update: {
          score: { increment: liked ? 1 : -1 }
        }
      });
    });

    return NextResponse.json({ liked, likesCount: newLikesCount });
  } catch (error: any) {
    console.error('Error toggling post like:', error);
    return NextResponse.json({ error: 'Server error liking post' }, { status: 500 });
  }
}
