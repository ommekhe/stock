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
    const currentUserId = session.userId;

    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId') || currentUserId;

    // Fetch user profile
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        clubMemberships: {
          include: {
            club: true
          }
        },
        achievements: true
      }
    });

    if (!user || !user.profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    // JIT Profile Visitor Logging
    if (currentUserId !== userId) {
      try {
        await prisma.profileVisitor.upsert({
          where: {
            profileId_visitorId: {
              profileId: userId,
              visitorId: currentUserId
            }
          },
          create: {
            profileId: userId,
            visitorId: currentUserId
          },
          update: {
            visitedAt: new Date()
          }
        });
      } catch (e) {
        console.error('Error logging profile visitor:', e);
      }
    }

    // 1. Calculate Net Worth & Portfolio holdings
    const userWallet = await prisma.userWallet.findUnique({ where: { userId } });
    const holdings = await prisma.holding.findMany({
      where: { userId },
      include: { asset: true }
    });
    const cash = userWallet?.balance ?? 0.0;
    const portfolioValue = holdings.reduce((sum, h) => sum + h.quantity * h.asset.currentPrice, 0.0);
    const netWorth = cash + portfolioValue;

    // 2. FIFO trade analytics math
    const buyTrades = await prisma.trade.findMany({
      where: { buyerId: userId },
      include: { buyOrder: { include: { asset: true } } }
    });
    const sellTrades = await prisma.trade.findMany({
      where: { sellerId: userId },
      include: { buyOrder: { include: { asset: true } } }
    });
    const totalTrades = buyTrades.length + sellTrades.length;

    const allTrades = [
      ...buyTrades.map(t => ({ ...t, isBuy: true, asset: t.buyOrder.asset })),
      ...sellTrades.map(t => ({ ...t, isBuy: false, asset: t.buyOrder.asset }))
    ].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    const assetBuys: Record<string, { price: number; qty: number }[]> = {};
    let winningTrades = 0;
    let losingTrades = 0;
    let totalRealizedPnL = 0;
    const assetVolumes: Record<string, number> = {};

    for (const t of allTrades) {
      const assetId = t.assetId;
      const symbol = t.asset.symbol;
      assetVolumes[symbol] = (assetVolumes[symbol] || 0) + (t.price * t.quantity);

      if (t.isBuy) {
        if (!assetBuys[assetId]) assetBuys[assetId] = [];
        assetBuys[assetId].push({ price: t.price, qty: t.quantity });
      } else {
        let remainingQty = t.quantity;
        let buyCost = 0;
        const buys = assetBuys[assetId] || [];
        while (remainingQty > 0 && buys.length > 0) {
          const firstBuy = buys[0];
          const matchQty = Math.min(remainingQty, firstBuy.qty);
          buyCost += matchQty * firstBuy.price;
          firstBuy.qty -= matchQty;
          remainingQty -= matchQty;
          if (firstBuy.qty <= 0) buys.shift();
        }
        const revenue = t.quantity * t.price;
        const pnl = revenue - buyCost;
        totalRealizedPnL += pnl;
        if (pnl > 0) winningTrades++;
        else if (pnl < 0) losingTrades++;
      }
    }

    const winRate = (winningTrades + losingTrades) > 0
      ? (winningTrades / (winningTrades + losingTrades)) * 100
      : 0.0;

    // Favourite Asset
    let favoriteAsset = '-';
    let maxVolume = 0;
    for (const [sym, vol] of Object.entries(assetVolumes)) {
      if (vol > maxVolume) {
        maxVolume = vol;
        favoriteAsset = sym;
      }
    }

    // 3. Followers / Following
    const followersCount = await prisma.communityFollow.count({
      where: { targetId: userId, targetType: 'TRADER' }
    });
    const followingCount = await prisma.communityFollow.count({
      where: { followerId: userId, targetType: 'TRADER' }
    });
    const isFollowing = await prisma.communityFollow.findUnique({
      where: {
        followerId_targetId_targetType: {
          followerId: currentUserId,
          targetId: userId,
          targetType: 'TRADER'
        }
      }
    }) ? true : false;

    // Check if liked
    const isLiked = await prisma.userProfileLike.findUnique({
      where: {
        likerId_profileId: {
          likerId: currentUserId,
          profileId: user.profile.id
        }
      }
    }) ? true : false;

    // Check if friends
    const isFriend = await prisma.friend.findUnique({
      where: {
        userId_friendId: {
          userId: currentUserId,
          friendId: userId
        }
      }
    }) ? true : false;

    // Check friend request status
    const sentRequest = await prisma.friendRequest.findUnique({
      where: {
        senderId_receiverId: {
          senderId: currentUserId,
          receiverId: userId
        }
      }
    });
    const receivedRequest = await prisma.friendRequest.findUnique({
      where: {
        senderId_receiverId: {
          senderId: userId,
          receiverId: currentUserId
        }
      }
    });
    const friendRequestStatus = sentRequest ? 'SENT' : receivedRequest ? 'RECEIVED' : 'NONE';

    // 4. Guild info
    const guildMember = user.clubMemberships[0];
    const guild = guildMember ? guildMember.club : null;

    // Fetch visitor, friend counts & compute reputation
    const visitorCount = await prisma.profileVisitor.count({ where: { profileId: userId } });
    const friendCount = await prisma.friend.count({ where: { userId } });
    const communityPostsCount = await prisma.communityPost.count({ where: { userId } });
    const completedMissionsCount = await prisma.userMissionProgress.count({ where: { userId, completed: true } });
    const streak = user.profile.currentStreak || 0;
    const reputation = Math.min(100, 50 + (communityPostsCount * 2) + (completedMissionsCount * 1.5) + (winRate > 0 ? 10 : 0) + (streak * 2));

    // 5. Recent Activity Feed
    const recentActivity = await prisma.communityPost.findMany({
      take: 10,
      where: { userId },
      include: {
        likes: true,
        comments: true,
        asset: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    const progression = await prisma.userProgression.findUnique({
      where: { userId }
    });

    return NextResponse.json({
      success: true,
      profile: {
        id: user.id,
        username: user.profile.username,
        avatar: user.profile.avatar,
        biography: user.profile.biography,
        title: user.profile.title,
        level: user.profile.level,
        xp: progression?.lifetimeXp ?? user.profile.xp,
        currentXp: progression?.currentXp ?? 0,
        xpToNextLevel: progression?.xpToNextLevel ?? 100,
        rank: '',
        frameId: user.profile.frameId,
        equippedFrame: user.profile.equippedFrame || 'default',
        equippedBackground: user.profile.equippedBackground || 'default',
        equippedColor: user.profile.equippedColor || 'default',
        equippedBadge: user.profile.equippedBadge || 'default',
        equippedEffect: user.profile.equippedEffect || 'default',
        equippedTheme: user.profile.equippedTheme || 'default',
        isPremium: user.profile.isPremium,
        country: user.profile.country,
        bannerUrl: user.profile.bannerUrl,
        likesCount: user.profile.likesCount,
        portfolioIsPublic: user.profile.portfolioIsPublic,
        createdAt: user.createdAt
      },
      netWorth,
      portfolioValue,
      totalProfit: totalRealizedPnL,
      winRate,
      totalTrades,
      favoriteAsset,
      guild,
      followersCount,
      followingCount,
      visitorCount,
      friendCount,
      reputation,
      isFollowing,
      isLiked,
      isFriend,
      friendRequestStatus,
      achievements: user.achievements,
      recentActivity,
      portfolio: (user.profile.portfolioIsPublic || userId === currentUserId) ? {
        cash,
        holdings: holdings.map(h => ({
          symbol: h.asset.symbol,
          name: h.asset.name,
          quantity: h.quantity,
          avgPrice: h.averagePrice,
          currentPrice: h.asset.currentPrice,
          marketValue: h.quantity * h.asset.currentPrice
        }))
      } : null
    });
  } catch (error: any) {
    console.error('Fetch public profile error:', error);
    return NextResponse.json({ error: 'Server error retrieving profile' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const currentUserId = session.userId;
    const body = await req.json();
    const { action, targetUserId } = body;

    if (!targetUserId) {
      return NextResponse.json({ error: 'Target User ID is required' }, { status: 400 });
    }

    if (action === 'TOGGLE_FOLLOW') {
      const existing = await prisma.communityFollow.findUnique({
        where: {
          followerId_targetId_targetType: {
            followerId: currentUserId,
            targetId: targetUserId,
            targetType: 'TRADER'
          }
        }
      });

      if (existing) {
        await prisma.communityFollow.delete({
          where: { id: existing.id }
        });
        return NextResponse.json({ success: true, following: false });
      } else {
        await prisma.communityFollow.create({
          data: {
            followerId: currentUserId,
            targetId: targetUserId,
            targetType: 'TRADER'
          }
        });
        // Create follow notification
        const senderProfile = await prisma.userProfile.findUnique({ where: { userId: currentUserId } });
        await prisma.notification.create({
          data: {
            userId: targetUserId,
            type: 'SOCIAL_ALERT',
            title: 'New Follower!',
            message: `${senderProfile?.username || 'Someone'} started following your trading activity.`,
            linkUrl: `/dashboard?tab=community&profileUserId=${currentUserId}`
          }
        });

        // Advance follow mission progress
        const { advanceMissionProgress } = await import('@/lib/missions');
        await advanceMissionProgress(currentUserId, 'FOLLOW', 1);

        return NextResponse.json({ success: true, following: true });
      }
    }

    if (action === 'TOGGLE_LIKE') {
      const targetProfile = await prisma.userProfile.findUnique({
        where: { userId: targetUserId }
      });
      if (!targetProfile) {
        return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
      }

      const existingLike = await prisma.userProfileLike.findUnique({
        where: {
          likerId_profileId: {
            likerId: currentUserId,
            profileId: targetProfile.id
          }
        }
      });

      if (existingLike) {
        await prisma.$transaction([
          prisma.userProfileLike.delete({ where: { id: existingLike.id } }),
          prisma.userProfile.update({
            where: { id: targetProfile.id },
            data: { likesCount: { decrement: 1 } }
          })
        ]);
        return NextResponse.json({ success: true, liked: false });
      } else {
        await prisma.$transaction([
          prisma.userProfileLike.create({
            data: {
              likerId: currentUserId,
              profileId: targetProfile.id
            }
          }),
          prisma.userProfile.update({
            where: { id: targetProfile.id },
            data: { likesCount: { increment: 1 } }
          })
        ]);
        // Create profile like notification
        const senderProfile = await prisma.userProfile.findUnique({ where: { userId: currentUserId } });
        await prisma.notification.create({
          data: {
            userId: targetUserId,
            type: 'SOCIAL_ALERT',
            title: 'Profile Liked!',
            message: `${senderProfile?.username || 'Someone'} liked your trading profile.`,
            linkUrl: `/dashboard?tab=community&profileUserId=${currentUserId}`
          }
        });
        return NextResponse.json({ success: true, liked: true });
      }
    }

    if (action === 'TOGGLE_PORTFOLIO_VISIBILITY') {
      const profile = await prisma.userProfile.findUnique({ where: { userId: currentUserId } });
      if (!profile) {
        return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
      }
      const updated = await prisma.userProfile.update({
        where: { id: profile.id },
        data: { portfolioIsPublic: !profile.portfolioIsPublic }
      });
      return NextResponse.json({ success: true, portfolioIsPublic: updated.portfolioIsPublic });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Profile action error:', error);
    return NextResponse.json({ error: 'Server error modifying profile' }, { status: 500 });
  }
}
