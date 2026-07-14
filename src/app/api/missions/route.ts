import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { generateDailyMissionsForUser } from '@/lib/missions';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const session = getAuthenticatedUser(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.userId;

    // Ensure missions are initialized/reset JIT
    await generateDailyMissionsForUser(userId);

    // Fetch user missions
    const allMissions = await prisma.userMissionProgress.findMany({
      where: { userId }
    });

    // Fetch battle pass
    let bp = await prisma.battlePass.findUnique({
      where: { userId }
    });
    if (!bp) {
      bp = await prisma.battlePass.create({
        data: {
          userId,
          level: 1,
          xp: 0,
          totalXp: 0
        }
      });
    }

    // Auto-seed Battle Pass rewards if empty in PostgreSQL
    const rewardsCount = await prisma.battlePassReward.count();
    if (rewardsCount === 0) {
      await prisma.battlePassReward.createMany({
        data: [
          { level: 1, isPremiumOnly: false, rewardType: 'VC', rewardValue: '100', imageUrl: '/rewards/vc.png' },
          { level: 1, isPremiumOnly: true, rewardType: 'AVATAR_FRAME', rewardValue: 'FrameGold', imageUrl: '/rewards/frame_gold.png' },
          { level: 2, isPremiumOnly: false, rewardType: 'XP', rewardValue: '50', imageUrl: '/rewards/xp.png' },
          { level: 2, isPremiumOnly: true, rewardType: 'VC', rewardValue: '500', imageUrl: '/rewards/vc.png' },
          { level: 3, isPremiumOnly: false, rewardType: 'VC', rewardValue: '200', imageUrl: '/rewards/vc.png' },
          { level: 3, isPremiumOnly: true, rewardType: 'XP', rewardValue: '100', imageUrl: '/rewards/xp.png' },
          { level: 4, isPremiumOnly: false, rewardType: 'XP', rewardValue: '100', imageUrl: '/rewards/xp.png' },
          { level: 4, isPremiumOnly: true, rewardType: 'TITLE', rewardValue: 'Elite Trader', imageUrl: '/rewards/title.png' },
          { level: 5, isPremiumOnly: false, rewardType: 'VC', rewardValue: '500', imageUrl: '/rewards/vc.png' },
          { level: 5, isPremiumOnly: true, rewardType: 'VC', rewardValue: '1000', imageUrl: '/rewards/vc.png' },
          { level: 6, isPremiumOnly: false, rewardType: 'XP', rewardValue: '200', imageUrl: '/rewards/xp.png' },
          { level: 6, isPremiumOnly: true, rewardType: 'AVATAR_FRAME', rewardValue: 'FramePlatinum', imageUrl: '/rewards/frame_platinum.png' },
          { level: 7, isPremiumOnly: false, rewardType: 'VC', rewardValue: '1000', imageUrl: '/rewards/vc.png' },
          { level: 7, isPremiumOnly: true, rewardType: 'PREMIUM_CRATE', rewardValue: 'Gold Crate', imageUrl: '/rewards/crate.png' },
          { level: 8, isPremiumOnly: false, rewardType: 'XP', rewardValue: '500', imageUrl: '/rewards/xp.png' },
          { level: 8, isPremiumOnly: true, rewardType: 'VC', rewardValue: '2000', imageUrl: '/rewards/vc.png' },
          { level: 9, isPremiumOnly: false, rewardType: 'VC', rewardValue: '2000', imageUrl: '/rewards/vc.png' },
          { level: 9, isPremiumOnly: true, rewardType: 'PROFILE_BADGE', rewardValue: 'Master Badge', imageUrl: '/rewards/badge.png' },
          { level: 10, isPremiumOnly: false, rewardType: 'VC', rewardValue: '5000', imageUrl: '/rewards/vc.png' },
          { level: 10, isPremiumOnly: true, rewardType: 'TITLE', rewardValue: 'Season Baron', imageUrl: '/rewards/title.png' },
        ]
      });
    }

    const bpRewards = await prisma.battlePassReward.findMany({
      orderBy: { level: 'asc' }
    });
    const claimedRewards = await prisma.claimedBattlePassReward.findMany({
      where: { userId }
    });

    const daily = allMissions.filter(m => m.type === 'DAILY');
    const weekly = allMissions.filter(m => m.type === 'WEEKLY');
    const season = allMissions.filter(m => m.type === 'SEASON');
    const achievements = allMissions.filter(m => m.type === 'ACHIEVEMENT');

    // Calculate time remaining for daily reset (relative to next 12:00 AM IST)
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const nowIST = new Date(now.getTime() + istOffset);
    const nextMidnightIST = new Date(nowIST);
    nextMidnightIST.setHours(24, 0, 0, 0); // Next 12:00 AM IST
    const msRemaining = nextMidnightIST.getTime() - nowIST.getTime();
    const hoursRemaining = Math.max(0, Math.floor(msRemaining / (1000 * 60 * 60)));

    return NextResponse.json({
      success: true,
      daily,
      weekly,
      season,
      achievements,
      battlePass: bp,
      bpRewards,
      claimedRewards,
      hoursRemaining
    });
  } catch (error: any) {
    console.error('Fetch missions error:', error);
    return NextResponse.json({ error: 'Server error retrieving missions' }, { status: 500 });
  }
}
