import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';
import { awardXp, XpAction } from '@/lib/xpEngine';

const prisma = new PrismaClient();

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = payload.userId;

    const { rewardId } = await req.json();
    if (!rewardId) {
      return NextResponse.json({ error: 'Reward ID is required' }, { status: 400 });
    }

    const reward = await prisma.battlePassReward.findUnique({
      where: { id: rewardId }
    });
    if (!reward) {
      return NextResponse.json({ error: 'Roadmap reward tier not found' }, { status: 404 });
    }

    // Fetch user profile
    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!profile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 });
    }

    // Check level eligibility
    if (profile.level < reward.level) {
      return NextResponse.json({ error: `You must reach Trader Level ${reward.level} to claim this reward.` }, { status: 400 });
    }

    // Check premium eligibility
    if (reward.isPremiumOnly && !profile.isPremium) {
      return NextResponse.json({ error: 'Premium membership required.' }, { status: 400 });
    }

    // Check if already claimed
    const existing = await prisma.claimedBattlePassReward.findUnique({
      where: {
        userId_rewardId: {
          userId,
          rewardId
        }
      }
    });
    if (existing) {
      return NextResponse.json({ error: 'Reward already claimed.' }, { status: 400 });
    }

    // Process reward claim in a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create claimed record
      await tx.claimedBattlePassReward.create({
        data: {
          userId,
          rewardId
        }
      });

      let coinGained = 0;
      let xpGained = 0;
      let detailMsg = '';

      if (reward.rewardType === 'VC') {
        coinGained = parseFloat(reward.rewardValue);
        await tx.userWallet.update({
          where: { userId },
          data: { balance: { increment: coinGained } }
        });
        detailMsg = `Credited ${coinGained} VCoins`;
      } else if (reward.rewardType === 'XP') {
        xpGained = parseInt(reward.rewardValue, 10);
        detailMsg = `Credited ${xpGained} Trader Score (TS)`;
      } else if (reward.rewardType === 'TITLE') {
        await tx.userProfile.update({
          where: { userId },
          data: { title: reward.rewardValue }
        });
        detailMsg = `Equipped Title: "${reward.rewardValue}"`;
      } else if (reward.rewardType === 'AVATAR_FRAME') {
        await tx.userProfile.update({
          where: { userId },
          data: { bannerUrl: reward.rewardValue } // Save cosmetic frame in bannerUrl
        });
        detailMsg = `Cosmetic Avatar Frame unlocked: "${reward.rewardValue}"`;
      } else if (reward.rewardType === 'PROFILE_BADGE') {
        // Find or create Badge SKU
        let badgeRecord = await tx.badge.findUnique({ where: { sku: 'BP_' + reward.level } });
        if (!badgeRecord) {
          badgeRecord = await tx.badge.create({
            data: {
              sku: 'BP_' + reward.level,
              name: reward.rewardValue,
              description: `Unlocked from Level Roadmap Level ${reward.level}`,
              imageUrl: '/rewards/badge.png'
            }
          });
        }
        await tx.userBadge.upsert({
          where: {
            userId_badgeId: { userId, badgeId: badgeRecord.id }
          },
          create: {
            userId,
            badgeId: badgeRecord.id
          },
          update: {}
        });
        detailMsg = `Profile Badge unlocked: "${reward.rewardValue}"`;
      } else {
        // Crate or cosmetics
        coinGained = 500; // fallback
        await tx.userWallet.update({
          where: { userId },
          data: { balance: { increment: 500 } }
        });
        detailMsg = `Opened crate: Unlocked ${reward.rewardValue} (+500 VC)`;
      }

      // Log activity
      await tx.activityFeed.create({
        data: {
          userId,
          type: 'BADGE_UNLOCK',
          content: `@${profile.username || 'Trader'} claimed Level ${reward.level} reward: ${reward.rewardValue}`
        }
      });

      return { coinGained, xpGained, detailMsg };
    });

    if (result.xpGained > 0) {
      await awardXp({
        userId,
        action: XpAction.ADMIN_REWARD,
        reason: `Level Roadmap Level ${reward.level} reward`,
        overrideXp: result.xpGained,
        skipCaps: true
      });
    }

    const refreshedWallet = await prisma.userWallet.findUnique({ where: { userId } });
    const refreshedProfile = await prisma.userProfile.findUnique({ where: { userId } });

    return NextResponse.json({
      success: true,
      message: `Successfully claimed Level ${reward.level} reward!`,
      detail: result.detailMsg,
      vcoins: refreshedWallet?.balance,
      xp: refreshedProfile?.xp,
      level: refreshedProfile?.level,
      title: refreshedProfile?.title
    });
  } catch (error: any) {
    console.error('Claim battle pass reward error:', error);
    return NextResponse.json({ error: error.message || 'Server error claiming Battle Pass reward' }, { status: 500 });
  }
}
