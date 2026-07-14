import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const assetId = searchParams.get('assetId');
    const predictionId = searchParams.get('predictionId');

    let postId = searchParams.get('postId');

    if (!postId && predictionId) {
      // Find the community post linked to this prediction
      const linkedPost = await prisma.communityPost.findFirst({
        where: { predictionDataId: predictionId }
      });
      if (linkedPost) {
        postId = linkedPost.id;
      }
    }

    if (!postId && assetId) {
      // Find the first general discussion post for this asset
      const linkedPost = await prisma.communityPost.findFirst({
        where: { assetId, type: 'DISCUSSION' }
      });
      if (linkedPost) {
        postId = linkedPost.id;
      }
    }

    if (!postId) {
      return NextResponse.json({ comments: [] });
    }

    const dbComments = await prisma.communityComment.findMany({
      where: { postId, parentId: null },
      include: {
        user: {
          include: { profile: true }
        },
        replies: {
          include: {
            user: { include: { profile: true } }
          }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    const comments = dbComments.map((c: any) => ({
      id: c.id,
      postId: c.postId,
      userId: c.userId,
      content: c.content,
      createdAt: c.createdAt,
      user: {
        username: c.user.profile?.username || 'Trader',
        avatar: c.user.profile?.avatar || '/avatars/default.png',
        rank: c.user.profile?.rank || 'Bronze V'
      },
      replies: c.replies.map((rep: any) => ({
        id: rep.id,
        content: rep.content,
        createdAt: rep.createdAt,
        user: {
          username: rep.user.profile?.username || 'Trader',
          avatar: rep.user.profile?.avatar || '/avatars/default.png'
        }
      }))
    }));

    return NextResponse.json({ comments });
  } catch (error: any) {
    console.error('Fetch comments error:', error);
    return NextResponse.json({ error: 'Server error retrieving discussions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { assetId, predictionId, content } = await req.json();
    let { postId } = await req.json().catch(() => ({}));

    if (!content || content.trim().length === 0) {
      return NextResponse.json({ error: 'Comment content cannot be empty' }, { status: 400 });
    }

    if (!postId && predictionId) {
      const linkedPost = await prisma.communityPost.findFirst({
        where: { predictionDataId: predictionId }
      });
      if (linkedPost) postId = linkedPost.id;
    }

    if (!postId && assetId) {
      // Find or create a default discussion post for this asset
      let linkedPost = await prisma.communityPost.findFirst({
        where: { assetId, type: 'DISCUSSION' }
      });
      if (!linkedPost) {
        linkedPost = await prisma.communityPost.create({
          data: {
            userId: payload.userId,
            assetId,
            type: 'DISCUSSION',
            content: `General discussion about asset.`
          }
        });
      }
      postId = linkedPost.id;
    }

    if (!postId) {
      return NextResponse.json({ error: 'Post ID is required' }, { status: 400 });
    }

    const comment = await prisma.communityComment.create({
      data: {
        userId: payload.userId,
        postId,
        content
      },
      include: {
        user: {
          include: { profile: true }
        }
      }
    });

    const mappedComment = {
      id: comment.id,
      postId: comment.postId,
      userId: comment.userId,
      content: comment.content,
      createdAt: comment.createdAt,
      user: {
        username: comment.user.profile?.username || 'Trader',
        avatar: comment.user.profile?.avatar || '/avatars/default.png',
        rank: comment.user.profile?.rank || 'Bronze V'
      }
    };

    return NextResponse.json({
      success: true,
      message: 'Comment posted successfully',
      comment: mappedComment
    });
  } catch (error: any) {
    console.error('Post comment error:', error);
    return NextResponse.json({ error: error.message || 'Server error posting comment' }, { status: 500 });
  }
}
