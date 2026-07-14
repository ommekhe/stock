import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = payload.userId;

    // 1. Featured Traders (highest level / most profile likes)
    const featuredTraders = await prisma.user.findMany({
      take: 5,
      where: {
        id: { not: userId }
      },
      include: {
        profile: true
      },
      orderBy: [
        { profile: { level: 'desc' } }
      ]
    });

    // 2. Trending Guilds (CommunityClub)
    const trendingGuilds = await prisma.communityClub.findMany({
      take: 5,
      include: {
        members: {
          include: {
            user: {
              include: { profile: true }
            }
          }
        }
      },
      orderBy: {
        level: 'desc'
      }
    });

    // 3. Global Community Feed (CommunityPost merged with ActivityFeed)
    const posts = await prisma.communityPost.findMany({
      take: 20,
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
          }
        },
        asset: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    const activities = await prisma.activityFeed.findMany({
      take: 20,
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

    const globalFeed = [
      ...posts.map(p => ({ ...p, likedByUser: p.likes.some(l => l.userId === userId) })),
      ...feedActivities
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 30);

    // 4. Friend list & Friend IDs for suggestions/activity
    const friends = await prisma.friend.findMany({
      where: { userId },
      select: { friendId: true }
    });
    const friendIds = friends.map(f => f.friendId);

    // Friend requests sent/received to filter suggestions
    const sentReqs = await prisma.friendRequest.findMany({
      where: { senderId: userId },
      select: { receiverId: true }
    });
    const receivedReqs = await prisma.friendRequest.findMany({
      where: { receiverId: userId },
      select: { senderId: true }
    });
    const excludedIds = [
      userId,
      ...friendIds,
      ...sentReqs.map(r => r.receiverId),
      ...receivedReqs.map(r => r.senderId)
    ];

    // 5. Suggested Friends Recommender Engine
    const currentUserProfile = await prisma.userProfile.findUnique({ where: { userId } });
    const currentUserHoldings = await prisma.holding.findMany({ where: { userId }, select: { assetId: true } });
    const userAssetIds = currentUserHoldings.map(h => h.assetId);

    const candidates = await prisma.user.findMany({
      where: {
        id: { notIn: excludedIds }
      },
      include: {
        profile: true,
        holdings: true
      }
    });

    const scoredCandidates = candidates.map(cand => {
      let score = 0;
      if (cand.profile && currentUserProfile) {
        // Level similarity closeness (up to 30 pts)
        const levelDiff = Math.abs(cand.profile.level - currentUserProfile.level);
        if (levelDiff <= 2) score += 30;
        else if (levelDiff <= 5) score += 15;

        // Same location country (10 pts)
        if (cand.profile.country === currentUserProfile.country) score += 10;
      }

      // Shared holding interests (15 pts per shared asset)
      const candAssetIds = cand.holdings.map(h => h.assetId);
      const sharedAssetsCount = candAssetIds.filter(id => userAssetIds.includes(id)).length;
      score += sharedAssetsCount * 15;

      return { user: cand, score };
    });

    const suggestedFriends = scoredCandidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(sc => ({
        id: sc.user.id,
        email: sc.user.email,
        createdAt: sc.user.createdAt,
        profile: sc.user.profile
      }));

    // 6. Friend Activity Feed (posts made by friends)
    const friendActivity = await prisma.communityPost.findMany({
      take: 10,
      where: {
        userId: { in: friendIds }
      },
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
          }
        },
        asset: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    // 7. Live Trading Activity (latest public trades)
    const liveTradingActivity = await prisma.trade.findMany({
      take: 10,
      include: {
        buyOrder: {
          include: {
            user: { include: { profile: true } },
            asset: true
          }
        },
        sellOrder: {
          include: {
            user: { include: { profile: true } }
          }
        }
      },
      orderBy: {
        timestamp: 'desc'
      }
    });

    // 8. Online members count (active within last 15 mins)
    const fifteenMinsAgo = new Date(Date.now() - 15 * 60 * 1000);
    const onlineMembersCount = await prisma.userProfile.count({
      where: {
        lastActiveDate: { gte: fifteenMinsAgo }
      }
    });

    // 9. Community Events (mocked weekly events or club events)
    const communityEvents = [
      {
        id: 'evt-1',
        title: 'Weekly Profit Challenge',
        description: 'Compete for the highest ROI over the next 7 days.',
        reward: '2,500 VCoins + Elite Badge',
        status: 'ACTIVE',
        endDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
      },
      {
        id: 'evt-2',
        title: 'Guild Wars: Season Kickoff',
        description: 'Aggregate member profits and fight for the top guild rank.',
        reward: '10,000 VCoins Guild Treasury Bonus',
        status: 'UPCOMING',
        endDate: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    return NextResponse.json({
      success: true,
      featuredTraders,
      trendingGuilds,
      globalFeed,
      suggestedFriends,
      friendActivity,
      liveTradingActivity,
      onlineMembersCount,
      communityEvents
    });
  } catch (error: any) {
    console.error('Community home fetch error:', error);
    return NextResponse.json({ error: 'Server error retrieving community data' }, { status: 500 });
  }
}
