import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { generateDailyMissionsForUser } from '@/lib/missions';
import { recordUserActivity } from '@/lib/streak';
import { awardXp, XpAction, getProgressionData } from '@/lib/xpEngine';


const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userExists = await prisma.user.findUnique({
      where: { id: payload.userId }
    });
    if (!userExists) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Refresh missions first
    await generateDailyMissionsForUser(payload.userId);
    
    // Record active login streak
    await recordUserActivity(payload.userId, 'LOGIN');

    // Award daily login XP via the centralized engine (once per day, anti-spam enforced)
    // Non-blocking — login response should not wait for XP computation
    awardXp({
      userId: payload.userId,
      action: XpAction.DAILY_LOGIN,
      reason: 'Daily login',
    }).catch(err => console.error('[XpEngine] Daily login XP error:', err));


    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        profile: true,
        wallet: true,
        holdings: {
          include: {
            asset: {
              include: {
                statistics: true
              }
            }
          }
        }
      }
    });

    if (!user || !user.profile || !user.wallet) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Calculate Portfolio Net Worth
    let holdingsValue = 0;
    for (const h of user.holdings) {
      holdingsValue += h.quantity * h.asset.currentPrice;
    }
    const netWorth = user.wallet.balance + holdingsValue;

    // Fetch trades manually and resolve assets via buyOrder linkage
    const trades = await prisma.trade.findMany({
      where: {
        OR: [
          { buyerId: user.id },
          { sellerId: user.id }
        ]
      },
      include: {
        buyOrder: {
          include: {
            asset: true
          }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: 20
    });

    const mappedTrades = trades.map((t: any) => ({
      id: t.id,
      buyOrderId: t.buyOrderId,
      sellOrderId: t.sellOrderId,
      buyerId: t.buyerId,
      sellerId: t.sellerId,
      price: t.price,
      quantity: t.quantity,
      timestamp: t.timestamp,
      asset: t.buyOrder?.asset || null
    }));

    // Fetch achievements
    const achievements = await prisma.userAchievement.findMany({
      where: { userId: user.id }
    });

    // Fetch daily missions progress
    const activeMissions = await prisma.userMissionProgress.findMany({
      where: { userId: user.id }
    });

    // Compute win rate from predictions
    const predictionPosts = await prisma.communityPost.findMany({
      where: { userId: user.id, type: 'PREDICTION' },
      include: { predictionData: true }
    });
    const predictions = predictionPosts.map(p => p.predictionData).filter(Boolean);
    const totalResolved = predictions.filter(p => p!.isResolved).length;
    const correctCount = predictions.filter(p => p!.isResolved && p!.isCorrect).length;
    const winRate = totalResolved > 0 ? parseFloat(((correctCount / totalResolved) * 100).toFixed(2)) : 0;

    // Fetch UserProgression details
    const progression = await prisma.userProgression.findUnique({
      where: { userId: user.id }
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        username: user.profile.username,
        vcoins: user.wallet.balance,
        xp: progression?.lifetimeXp ?? user.profile.xp,
        currentXp: progression?.currentXp ?? 0,
        level: user.profile.level,
        rank: '',
        xpToNextLevel: progression?.xpToNextLevel ?? 100,
        avatar: user.profile.avatar,
        frameId: user.profile.frameId,
        equippedFrame: user.profile.equippedFrame || 'default',
        equippedBackground: user.profile.equippedBackground || 'default',
        equippedColor: user.profile.equippedColor || 'default',
        equippedBadge: user.profile.equippedBadge || 'default',
        equippedEffect: user.profile.equippedEffect || 'default',
        equippedTheme: user.profile.equippedTheme || 'default',
        title: user.profile.title || '',
        badgeIds: [],
        isPremium: user.profile.isPremium,
        referralCode: user.profile.username,
        createdAt: user.createdAt,
        currentStreak: user.profile.currentStreak,
        bestStreak: user.profile.bestStreak,
        lastActiveDate: user.profile.lastActiveDate,
        netWorth,
        holdingsValue,
        winRate,
        holdings: user.holdings.map((h: any) => ({
          ...h,
          asset: {
            ...h.asset,
            currentPrice: h.asset.currentPrice
          }
        })),
        trades: mappedTrades,
        clan: null,
        clanRole: null,
        achievements,
        dailyMissions: activeMissions.map((m: any) => ({
          id: m.id,
          type: m.type,
          missionId: m.missionId,
          title: m.title,
          description: m.description,
          targetCount: m.targetValue,
          currentCount: m.progress,
          isCompleted: m.completed,
          claimed: m.claimed,
          createdAt: m.updatedAt,
          difficulty: m.difficulty,
          rewardVc: m.rewardVc,
          rewardXp: m.rewardXp,
          rewardType: m.rewardType
        }))
      }
    });
  } catch (error: any) {
    console.error('Session error:', error);
    return NextResponse.json({ error: 'Server error retrieving session' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const updateData: any = {};

    if (body.avatar !== undefined) {
      const validAvatars = [
        '/avatars/default.png',
        '/avatars/avatar1.png',
        '/avatars/avatar2.png',
        '/avatars/avatar3.png',
        '/avatars/avatar4.png',
        '/avatars/avatar5.png',
        '/avatars/avatar6.png',
        '/avatars/avatar7.png',
        '/avatars/avatar8.png',
        '/avatars/avatar9.png',
        '/avatars/avatar10.png'
      ];

      if (!validAvatars.includes(body.avatar)) {
        return NextResponse.json({ error: 'Invalid avatar choice' }, { status: 400 });
      }
      updateData.avatar = body.avatar;
    }

    if (body.isPremium !== undefined) {
      updateData.isPremium = body.isPremium;
    }

    if (body.frameId !== undefined) {
      updateData.frameId = body.frameId;
    }

    if (body.username !== undefined) {
      if (!body.username.trim()) {
        return NextResponse.json({ error: 'Username cannot be empty' }, { status: 400 });
      }
      const existingProfile = await prisma.userProfile.findUnique({
        where: { username: body.username }
      });
      if (existingProfile && existingProfile.userId !== payload.userId) {
        return NextResponse.json({ error: 'Username is already taken' }, { status: 400 });
      }
      updateData.username = body.username;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No update parameters provided' }, { status: 400 });
    }

    const updatedProfile = await prisma.userProfile.update({
      where: { userId: payload.userId },
      data: updateData
    });

    return NextResponse.json({
      message: 'Profile updated successfully',
      user: {
        id: updatedProfile.userId,
        avatar: updatedProfile.avatar,
        isPremium: updatedProfile.isPremium,
        frameId: updatedProfile.frameId
      }
    });
  } catch (error: any) {
    console.error('Update profile error:', error);
    return NextResponse.json({ error: 'Server error updating profile' }, { status: 500 });
  }
}
