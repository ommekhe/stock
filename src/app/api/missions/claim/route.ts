import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { awardXp, XpAction } from '@/lib/xpEngine';
import { createPortfolioSnapshot } from '@/lib/portfolio';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = payload.userId;

    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'Mission progress record ID is required' }, { status: 400 });
    }

    // Process claim in a transaction (only VC + marking claimed)
    const result = await prisma.$transaction(async (tx) => {
      const record = await tx.userMissionProgress.findUnique({
        where: { id }
      });

      if (!record || record.userId !== userId) {
        throw new Error('Mission record not found or unauthorized');
      }

      if (!record.completed) {
        throw new Error('Mission is not completed yet');
      }

      if (record.claimed) {
        throw new Error('Reward has already been claimed');
      }

      // Mark claimed
      await tx.userMissionProgress.update({
        where: { id },
        data: { claimed: true }
      });

      // Credit VC
      const updatedWallet = await tx.userWallet.update({
        where: { userId },
        data: { balance: { increment: record.rewardVc } }
      });

      // Increment Battle Pass XP (keeping BP system intact — separate from profile XP)
      let bp = await tx.battlePass.findUnique({ where: { userId } });
      if (!bp) {
        bp = await tx.battlePass.create({
          data: { userId, level: 1, xp: 0, totalXp: 0 }
        });
      }

      const totalNewBpXp = bp.xp + record.rewardXp;
      let newBpLevel = bp.level;
      let remainderXp = totalNewBpXp;
      while (remainderXp >= 1000) {
        newBpLevel++;
        remainderXp -= 1000;
      }

      const updatedBp = await tx.battlePass.update({
        where: { userId },
        data: { level: newBpLevel, xp: remainderXp, totalXp: bp.totalXp + record.rewardXp }
      });

      // Create Notification alert
      await tx.notification.create({
        data: {
          userId,
          type: 'TRANSACTION_ALERT',
          title: 'Mission Reward Claimed!',
          message: `Received ${record.rewardVc} VC & ${record.rewardXp} XP for completing "${record.title}"`,
          isRead: false
        }
      });

      // Create Portfolio Snapshot
      await createPortfolioSnapshot(tx, userId);

      return {
        rewardVc: record.rewardVc,
        rewardXp: record.rewardXp,
        missionTitle: record.title,
        missionType: record.type,
        missionDifficulty: record.difficulty,
        vcoins: updatedWallet.balance,
        bpLevel: updatedBp.level,
        bpXp: updatedBp.xp
      };
    });

    // ─────────────────────────────────────────────────────────────
    // Route XP through the centralized XP Engine (OUTSIDE transaction)
    // This awards profile XP, handles anti-spam, level-up, logging
    // ─────────────────────────────────────────────────────────────
    const xpAction = result.missionType === 'WEEKLY'     ? XpAction.MISSION_WEEKLY
                   : result.missionType === 'SEASON'      ? XpAction.MISSION_SEASONAL
                   : result.missionType === 'ACHIEVEMENT' ? XpAction.MISSION_ACHIEVEMENT
                   : XpAction.MISSION_DAILY;

    const xpResult = await awardXp({
      userId,
      action: xpAction,
      referenceId: id,
      reason: `Mission reward: "${result.missionTitle}"`,
      overrideXp: result.rewardXp, // use mission's actual XP value
      skipCaps: true, // mission rewards bypass daily caps (missions already limit themselves)
    });

    // Log activity feed entry
    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    if (profile) {
      await prisma.activityFeed.create({
        data: {
          userId,
          type: 'MISSION_CLAIM',
          content: `@${profile.username} claimed reward for completing mission: "${result.missionTitle}" (+${result.rewardVc} VC, +${result.rewardXp} XP)${xpResult.leveledUp ? ` 🎉 Reached Level ${xpResult.newLevel}!` : ''}`
        }
      });
    }

    return NextResponse.json({
      success: true,
      message: `Claimed ${result.rewardVc} VC and ${result.rewardXp} XP!`,
      vcoins: result.vcoins,
      xp: xpResult.newLifetimeXp,
      level: xpResult.newLevel,
      rank: profile?.rank || 'Bronze',
      currentXp: xpResult.currentXp,
      xpToNextLevel: xpResult.xpToNextLevel,
      xpAwarded: xpResult.awarded,
      leveledUp: xpResult.leveledUp,
      levelUpRewards: xpResult.levelUpRewards || [],
      bpLevel: result.bpLevel,
      bpXp: result.bpXp,
    });
  } catch (error: any) {
    console.error('Error claiming mission reward:', error);
    return NextResponse.json({ error: error.message || 'Server error claiming reward' }, { status: 500 });
  }
}
