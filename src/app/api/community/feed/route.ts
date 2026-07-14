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
    const posts = await prisma.communityPost.findMany({
      take: 30,
      include: {
        user: {
          include: { profile: true }
        },
        likes: true,
        comments: {
          include: {
            user: {
              include: { profile: true }
            }
          },
          orderBy: { createdAt: 'asc' }
        },
        asset: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    const activities = await prisma.activityFeed.findMany({
      take: 30,
      include: {
        user: {
          include: { profile: true }
        }
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    const feedActivities = activities.map(act => ({
      id: act.id,
      userId: act.userId,
      clubId: null,
      assetId: null,
      type: 'DISCUSSION',
      title: act.type === 'REGISTRATION' ? '🆕 New Trader'
        : act.type.startsWith('TRADE') ? '📈 Trade Match'
        : act.type === 'LEVEL_UP' ? '⚡ Level Up'
        : act.type === 'GUILD_CREATE' ? '🛡️ Guild Founded'
        : act.type === 'GUILD_JOIN' ? '👥 Guild Joined'
        : act.type === 'GUILD_LEAVE' ? '🏃 Guild Left'
        : '🎯 Mission Cleared',
      content: act.content,
      likesCount: 0,
      commentsCount: 0,
      createdAt: act.createdAt,
      updatedAt: act.createdAt,
      user: act.user,
      likes: [],
      comments: [],
      likedByUser: false,
      isSystemActivity: true
    }));

    const mergedFeed = [
      ...posts.map(p => ({ ...p, likedByUser: p.likes.some(l => l.userId === userId) })),
      ...feedActivities
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 40);

    return NextResponse.json({ success: true, posts: mergedFeed });
  } catch (error: any) {
    console.error('Fetch feed error:', error);
    return NextResponse.json({ error: 'Server error retrieving feed' }, { status: 500 });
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
    const { action, content, postId, clubId, assetId, title, commentId } = body;

    const userProfile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!userProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    if (action === 'CREATE_POST') {
      if (!content) {
        return NextResponse.json({ error: 'Post content is required.' }, { status: 400 });
      }

      // Add to user reputation (+5 points per post)
      await prisma.$transaction([
        prisma.communityPost.create({
          data: {
            userId,
            content,
            clubId,
            assetId,
            title: title || 'Discussion'
          }
        }),
        prisma.userProfile.update({
          where: { id: userProfile.id },
          data: { xp: { increment: 20 } } // grant some level XP too
        })
      ]);

      return NextResponse.json({ success: true, message: 'Post created successfully.' });
    }

    if (action === 'LIKE') {
      if (!postId) {
        return NextResponse.json({ error: 'Post ID is required' }, { status: 400 });
      }

      const existingLike = await prisma.communityLike.findUnique({
        where: {
          userId_postId: {
            userId,
            postId
          }
        }
      });

      const post = await prisma.communityPost.findUnique({ where: { id: postId } });
      if (!post) {
        return NextResponse.json({ error: 'Post not found.' }, { status: 404 });
      }

      if (existingLike) {
        await prisma.$transaction([
          prisma.communityLike.delete({ where: { id: existingLike.id } }),
          prisma.communityPost.update({
            where: { id: postId },
            data: { likesCount: { decrement: 1 } }
          })
        ]);
        return NextResponse.json({ success: true, liked: false });
      } else {
        await prisma.$transaction([
          prisma.communityLike.create({
            data: {
              userId,
              postId
            }
          }),
          prisma.communityPost.update({
            where: { id: postId },
            data: { likesCount: { increment: 1 } }
          })
        ]);

        // Notification to post owner
        if (post.userId !== userId) {
          await prisma.notification.create({
            data: {
              userId: post.userId,
              type: 'SOCIAL_ALERT',
              title: 'Post Liked!',
              message: `${userProfile.username} liked your post.`,
              linkUrl: '/dashboard?tab=community'
            }
          });
        }

        return NextResponse.json({ success: true, liked: true });
      }
    }

    if (action === 'COMMENT') {
      if (!postId || !content) {
        return NextResponse.json({ error: 'Post ID and comment content are required.' }, { status: 400 });
      }

      const post = await prisma.communityPost.findUnique({ where: { id: postId } });
      if (!post) {
        return NextResponse.json({ error: 'Post not found.' }, { status: 404 });
      }

      const comment = await prisma.communityComment.create({
        data: {
          postId,
          userId,
          content
        }
      });

      await prisma.communityPost.update({
        where: { id: postId },
        data: { commentsCount: { increment: 1 } }
      });

      // Notification
      if (post.userId !== userId) {
        await prisma.notification.create({
          data: {
            userId: post.userId,
            type: 'SOCIAL_ALERT',
            title: 'New Comment!',
            message: `${userProfile.username} commented on your post: "${content.substring(0, 30)}..."`,
            linkUrl: '/dashboard?tab=community'
          }
        });
      }

      return NextResponse.json({ success: true, comment });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Feed action error:', error);
    return NextResponse.json({ error: 'Server error modifying feed' }, { status: 500 });
  }
}
