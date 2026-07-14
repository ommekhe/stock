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

    const existingBookmark = await prisma.communityBookmark.findUnique({
      where: {
        userId_postId: {
          postId,
          userId: currentUser.userId
        }
      }
    });

    let bookmarked = false;

    if (existingBookmark) {
      await prisma.communityBookmark.delete({
        where: {
          userId_postId: {
            postId,
            userId: currentUser.userId
          }
        }
      });
      bookmarked = false;
    } else {
      await prisma.communityBookmark.create({
        data: {
          postId,
          userId: currentUser.userId
        }
      });
      bookmarked = true;
    }

    return NextResponse.json({ bookmarked });
  } catch (error: any) {
    console.error('Error toggling post bookmark:', error);
    return NextResponse.json({ error: 'Server error saving bookmark' }, { status: 500 });
  }
}
