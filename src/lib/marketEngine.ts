import { PrismaClient, PredictionData } from '@prisma/client';
import { awardXp, XpAction, syncProgression } from './xpEngine';

const prisma = new PrismaClient();

/**
 * Resolves expired prediction posts by comparing predicted target prices.
 */
export async function resolvePendingPredictions(): Promise<number> {
  const now = new Date();
  const pending = await prisma.predictionData.findMany({
    where: {
      isResolved: false,
      targetDate: { lte: now }
    },
    include: {
      posts: {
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

  let resolvedCount = 0;

  for (const pred of pending) {
    // A prediction record is attached to posts. Load target details.
    const post = pred.posts[0];
    if (!post || !post.asset || !post.asset.statistics) {
      // Missing linked asset stats: skip resolution
      continue;
    }

    const currentPrice = post.asset.currentPrice;
    const isBullish = pred.direction === 'BULLISH';
    const reachedTarget = isBullish 
      ? currentPrice >= pred.targetPrice 
      : currentPrice <= pred.targetPrice;

    // Resolve rewards
    const coinsReward = 300;

    await prisma.$transaction(async (tx) => {
      if (reachedTarget) {
        // Reward User Wallet (VCoins)
        await tx.userWallet.update({
          where: { userId: post.userId },
          data: { balance: { increment: coinsReward } }
        });

        await updateMissionProgressInTx(tx, post.userId, 'COMPLETE_PREDICTIONS', 1);
      }

      await tx.predictionData.update({
        where: { id: pred.id },
        data: {
          isResolved: true,
          isCorrect: reachedTarget
        }
      });
    });

    // Award XP via centralized engine (outside transaction)
    if (reachedTarget) {
      await awardXp({
        userId: post.userId,
        action: XpAction.PREDICTION_CORRECT,
        referenceId: pred.id,
        reason: 'Correct market prediction resolved',
      });
    }
    resolvedCount++;
  }

  return resolvedCount;
}

/**
 * @deprecated Use syncProgression from xpEngine instead.
 * Kept for backward compatibility. Delegates to the XP Engine.
 */
export async function verifyUserLevel(userId: string) {
  await syncProgression(userId);
}

/**
 * Updates daily mission progress for a specific user.
 */
export async function updateMissionProgress(userId: string, missionId: string, amount: number) {
  await prisma.$transaction(async (tx) => {
    await updateMissionProgressInTx(tx, userId, missionId, amount);
  });
}

/**
 * Inner transactional helper to progress user missions.
 */
async function updateMissionProgressInTx(tx: any, userId: string, missionId: string, amount: number) {
  const progressRecord = await tx.userMissionProgress.findUnique({
    where: {
      userId_missionId: {
        userId,
        missionId
      }
    }
  });

  if (progressRecord && !progressRecord.completed) {
    const targetThresholds: Record<string, number> = {
      'BUY_STOCKS': 3,
      'COMPLETE_PREDICTIONS': 2,
      'VISIT_CLUBS': 1
    };
    const target = targetThresholds[missionId] || 3;
    const newProgress = Math.min(target, progressRecord.progress + amount);
    const isCompleted = newProgress >= target;

    await tx.userMissionProgress.update({
      where: { id: progressRecord.id },
      data: {
        progress: newProgress,
        completed: isCompleted
      }
    });
  } else if (!progressRecord) {
    // Seed new progress record
    await tx.userMissionProgress.create({
      data: {
        userId,
        missionId,
        progress: amount,
        completed: false
      }
    });
  }
}
