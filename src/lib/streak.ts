import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const getISTDateString = (d: Date) => {
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(d.getTime() + istOffset);
  return istTime.toISOString().split('T')[0];
};

/**
 * Refreshes the user streak status JIT (just-in-time) to handle decay.
 * Resets streak to 0 if the user missed active participation yesterday.
 */
export async function refreshUserStreak(userId: string) {
  try {
    const profile = await prisma.userProfile.findUnique({
      where: { userId }
    });
    if (!profile || !profile.lastActiveDate) return profile;

    const now = new Date();
    const todayStr = getISTDateString(now);
    const lastActiveStr = getISTDateString(profile.lastActiveDate);

    if (todayStr === lastActiveStr) {
      return profile;
    }

    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = getISTDateString(yesterday);

    if (lastActiveStr === yesterdayStr) {
      return profile;
    }

    // Missed the consecutive window: Reset streak to 0
    const updated = await prisma.userProfile.update({
      where: { userId },
      data: { currentStreak: 0 }
    });
    return updated;
  } catch (err) {
    console.error(`Error refreshing streak for user ${userId}:`, err);
    return null;
  }
}

/**
 * Records user activity for streak tracking. Updates lastActiveDate and increments streak.
 */
export async function recordUserActivity(userId: string, activityType: string) {
  try {
    const profile = await prisma.userProfile.findUnique({
      where: { userId }
    });
    if (!profile) return;

    const now = new Date();
    const lastActive = profile.lastActiveDate;

    if (!lastActive) {
      await prisma.userProfile.update({
        where: { userId },
        data: {
          currentStreak: 1,
          bestStreak: 1,
          lastActiveDate: now
        }
      });
      return;
    }

    const todayStr = getISTDateString(now);
    const lastActiveStr = getISTDateString(lastActive);

    if (todayStr === lastActiveStr) {
      await prisma.userProfile.update({
        where: { userId },
        data: { lastActiveDate: now }
      });
      return;
    }

    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = getISTDateString(yesterday);

    if (lastActiveStr === yesterdayStr) {
      const newStreak = profile.currentStreak + 1;
      const newBest = Math.max(profile.bestStreak, newStreak);
      await prisma.userProfile.update({
        where: { userId },
        data: {
          currentStreak: newStreak,
          bestStreak: newBest,
          lastActiveDate: now
        }
      });
    } else {
      await prisma.userProfile.update({
        where: { userId },
        data: {
          currentStreak: 1,
          lastActiveDate: now
        }
      });
    }
  } catch (err) {
    console.error(`Error recording user activity for ${userId}:`, err);
  }
}
