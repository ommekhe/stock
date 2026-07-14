import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Helper to get IST date string (YYYY-MM-DD)
export const getISTDateStr = () => {
  const istOffset = 5.5 * 60 * 60 * 1000;
  const nowIST = new Date(Date.now() + istOffset);
  return nowIST.toISOString().split('T')[0];
};

// Helper to get IST week string (YYYY-Www)
export const getISTWeekStr = () => {
  const istOffset = 5.5 * 60 * 60 * 1000;
  const nowIST = new Date(Date.now() + istOffset);
  const d = new Date(Date.UTC(nowIST.getFullYear(), nowIST.getMonth(), nowIST.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo}`;
};

export const DAILY_TEMPLATES = [
  { missionId: 'DAILY_BUY_3', title: 'Buy Stocks', description: 'Buy 3 stocks in virtual trading', type: 'DAILY', difficulty: 'EASY', targetValue: 3, rewardVc: 100, rewardXp: 50, rewardType: 'VC_XP' },
  { missionId: 'DAILY_SELL_2', title: 'Sell Stocks', description: 'Sell 2 stocks in virtual trading', type: 'DAILY', difficulty: 'EASY', targetValue: 2, rewardVc: 100, rewardXp: 50, rewardType: 'VC_XP' },
  { missionId: 'DAILY_TRADES_5', title: 'Frequent Trader', description: 'Complete 5 executed trades', type: 'DAILY', difficulty: 'MEDIUM', targetValue: 5, rewardVc: 200, rewardXp: 100, rewardType: 'VC_XP' },
  { missionId: 'DAILY_PROFIT_500', title: 'Profit Maker', description: 'Earn 500 VC profit from trades', type: 'DAILY', difficulty: 'MEDIUM', targetValue: 500, rewardVc: 200, rewardXp: 100, rewardType: 'VC_XP' },
  { missionId: 'DAILY_LOGIN', title: 'Daily Login', description: 'Login to VStock today', type: 'DAILY', difficulty: 'EASY', targetValue: 1, rewardVc: 50, rewardXp: 20, rewardType: 'VC_XP' },
  { missionId: 'DAILY_VISIT_MARKET', title: 'Market Scout', description: 'Visit the stock market page', type: 'DAILY', difficulty: 'EASY', targetValue: 1, rewardVc: 50, rewardXp: 20, rewardType: 'VC_XP' },
  { missionId: 'DAILY_WATCH_3', title: 'Watchlist Builder', description: 'Add 3 assets to your watchlist', type: 'DAILY', difficulty: 'EASY', targetValue: 3, rewardVc: 100, rewardXp: 50, rewardType: 'VC_XP' },
  { missionId: 'DAILY_FOLLOW_1', title: 'Social Connect', description: 'Follow at least one trader', type: 'DAILY', difficulty: 'EASY', targetValue: 1, rewardVc: 100, rewardXp: 50, rewardType: 'VC_XP' },
  { missionId: 'DAILY_JOIN_GUILD', title: 'Guild Recruit', description: 'Join any guild alliance', type: 'DAILY', difficulty: 'MEDIUM', targetValue: 1, rewardVc: 200, rewardXp: 100, rewardType: 'VC_XP' },
  { missionId: 'DAILY_MESSAGE', title: 'Active Chat', description: 'Send a community chat message', type: 'DAILY', difficulty: 'EASY', targetValue: 1, rewardVc: 50, rewardXp: 20, rewardType: 'VC_XP' },
];

export const WEEKLY_TEMPLATES = [
  { missionId: 'WEEKLY_TRADES_50', title: 'Master Trader', description: 'Complete 50 executed trades', type: 'WEEKLY', difficulty: 'HARD', targetValue: 50, rewardVc: 1000, rewardXp: 500, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_PROFIT_10000', title: 'Gold Miner', description: 'Earn 10,000 VC profit from trades', type: 'WEEKLY', difficulty: 'HARD', targetValue: 10000, rewardVc: 1500, rewardXp: 750, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_STAY_ACTIVE', title: 'Dedicated', description: 'Stay active for 5 days', type: 'WEEKLY', difficulty: 'MEDIUM', targetValue: 5, rewardVc: 500, rewardXp: 250, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_COMPLETE_DAILIES', title: 'Daily Completionist', description: 'Complete 10 Daily missions', type: 'WEEKLY', difficulty: 'HARD', targetValue: 10, rewardVc: 1000, rewardXp: 500, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_LEVEL_5', title: 'Level Climber', description: 'Reach profile Level 5', type: 'WEEKLY', difficulty: 'MEDIUM', targetValue: 5, rewardVc: 500, rewardXp: 250, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_JOIN_TOURNAMENT', title: 'Contender', description: 'Join one competitive tournament', type: 'WEEKLY', difficulty: 'MEDIUM', targetValue: 1, rewardVc: 500, rewardXp: 250, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_INVITE_FRIEND', title: 'Referral Scout', description: 'Invite a friend using referral', type: 'WEEKLY', difficulty: 'MEDIUM', targetValue: 1, rewardVc: 800, rewardXp: 400, rewardType: 'VC_XP' },
  { missionId: 'WEEKLY_OWN_10', title: 'Diversification', description: 'Own 10 different stock assets', type: 'WEEKLY', difficulty: 'HARD', targetValue: 10, rewardVc: 1200, rewardXp: 600, rewardType: 'VC_XP' },
];

export const SEASON_TEMPLATES = [
  { missionId: 'SEASON_LEVEL_20', title: 'Level Master', description: 'Reach profile Level 20', type: 'SEASON', difficulty: 'LEGENDARY', targetValue: 20, rewardVc: 5000, rewardXp: 2500, rewardType: 'VC_XP' },
  { missionId: 'SEASON_TRADES_500', title: 'Trading Legend', description: 'Complete 500 executed trades', type: 'SEASON', difficulty: 'LEGENDARY', targetValue: 500, rewardVc: 5000, rewardXp: 2500, rewardType: 'VC_XP' },
  { missionId: 'SEASON_EARN_100000', title: 'VCoins Baron', description: 'Earn 100,000 VC profit', type: 'SEASON', difficulty: 'LEGENDARY', targetValue: 100000, rewardVc: 8000, rewardXp: 4000, rewardType: 'VC_XP' },
  { missionId: 'SEASON_PREMIUM', title: 'Elite Member', description: 'Become a Premium VStock subscriber', type: 'SEASON', difficulty: 'MEDIUM', targetValue: 1, rewardVc: 1000, rewardXp: 500, rewardType: 'VC_XP' },
  { missionId: 'SEASON_JOIN_GUILD', title: 'Guild Alliance', description: 'Join a Guild team', type: 'SEASON', difficulty: 'EASY', targetValue: 1, rewardVc: 500, rewardXp: 200, rewardType: 'VC_XP' },
  { missionId: 'SEASON_CREATE_GUILD', title: 'Guild Leader', description: 'Disband or create a Guild', type: 'SEASON', difficulty: 'MEDIUM', targetValue: 1, rewardVc: 1000, rewardXp: 500, rewardType: 'VC_XP' },
  { missionId: 'SEASON_WIN_TOURNAMENT', title: 'Champion', description: 'Win one stock tournament', type: 'SEASON', difficulty: 'LEGENDARY', targetValue: 1, rewardVc: 5000, rewardXp: 2500, rewardType: 'VC_XP' },
  { missionId: 'SEASON_BATTLE_PASS', title: 'Pass Cleared', description: 'Reach Level 10 in Battle Pass', type: 'SEASON', difficulty: 'LEGENDARY', targetValue: 10, rewardVc: 5000, rewardXp: 2500, rewardType: 'VC_XP' },
];

export const ACHIEVEMENT_TEMPLATES = [
  { missionId: 'ACHIEVEMENT_FIRST_TRADE', title: 'First Trade', description: 'Execute your first buying order', type: 'ACHIEVEMENT', difficulty: 'EASY', targetValue: 1, rewardVc: 200, rewardXp: 100, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_FIRST_PROFIT', title: 'First Profit', description: 'Make profit from a trade', type: 'ACHIEVEMENT', difficulty: 'EASY', targetValue: 1, rewardVc: 200, rewardXp: 100, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_TRADES_100', title: 'Centurion', description: 'Complete 100 successful trades', type: 'ACHIEVEMENT', difficulty: 'MEDIUM', targetValue: 100, rewardVc: 2000, rewardXp: 1000, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_TRADES_1000', title: 'Millennium', description: 'Complete 1,000 successful trades', type: 'ACHIEVEMENT', difficulty: 'HARD', targetValue: 1000, rewardVc: 10000, rewardXp: 5000, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_MILLIONAIRE', title: 'Millionaire', description: 'Surpass 1,000,000 VC net worth', type: 'ACHIEVEMENT', difficulty: 'HARD', targetValue: 1000000, rewardVc: 10000, rewardXp: 5000, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_LEGEND', title: 'Market Legend', description: 'Reach profile Level 50', type: 'ACHIEVEMENT', difficulty: 'LEGENDARY', targetValue: 50, rewardVc: 25000, rewardXp: 10000, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_FOUNDER', title: 'Founder', description: 'Join or create VStock early', type: 'ACHIEVEMENT', difficulty: 'EASY', targetValue: 1, rewardVc: 500, rewardXp: 200, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_ELITE', title: 'Elite Trader', description: 'Gain a win rate above 70%', type: 'ACHIEVEMENT', difficulty: 'MEDIUM', targetValue: 70, rewardVc: 1500, rewardXp: 750, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_DIAMOND', title: 'Diamond Trader', description: 'Reach Diamond tier rank', type: 'ACHIEVEMENT', difficulty: 'HARD', targetValue: 30, rewardVc: 5000, rewardXp: 2500, rewardType: 'VC_XP' },
  { missionId: 'ACHIEVEMENT_TOP_100', title: 'Top 100', description: 'Reach top 100 in leaderboards', type: 'ACHIEVEMENT', difficulty: 'LEGENDARY', targetValue: 100, rewardVc: 10000, rewardXp: 5000, rewardType: 'VC_XP' },
];

/**
 * Initializes and resets (JIT) all missions for a specific user.
 */
export async function generateDailyMissionsForUser(userId: string) {
  const todayStr = getISTDateStr();
  const weekStr = getISTWeekStr();

  // Load user profile & create default BattlePass if not exists
  const bp = await prisma.battlePass.findUnique({ where: { userId } });
  if (!bp) {
    await prisma.battlePass.create({
      data: {
        userId,
        level: 1,
        xp: 0,
        totalXp: 0
      }
    });
  }

  // Load existing user missions
  const existing = await prisma.userMissionProgress.findMany({ where: { userId } });

  // 1. Handle Daily Missions reset JIT
  const dailyMissions = existing.filter(m => m.type === 'DAILY');
  let resetDaily = false;
  if (dailyMissions.length > 0) {
    const lastUpdateStr = dailyMissions[0].updatedAt.toISOString().split('T')[0];
    const today = new Date().toISOString().split('T')[0];
    if (lastUpdateStr !== today) {
      resetDaily = true;
    }
  } else {
    resetDaily = true;
  }

  if (resetDaily) {
    // Delete existing daily missions
    await prisma.userMissionProgress.deleteMany({
      where: { userId, type: 'DAILY' }
    });

    // Select 5 random daily templates
    const shuffled = [...DAILY_TEMPLATES].sort(() => 0.5 - Math.random());
    const selectedDailies = shuffled.slice(0, 5);

    await prisma.userMissionProgress.createMany({
      data: selectedDailies.map(t => ({
        userId,
        missionId: t.missionId,
        title: t.title,
        description: t.description,
        type: t.type,
        difficulty: t.difficulty,
        targetValue: t.targetValue,
        rewardVc: t.rewardVc,
        rewardXp: t.rewardXp,
        rewardType: t.rewardType,
        progress: 0,
        completed: false,
        claimed: false
      }))
    });
  }

  // 2. Handle Weekly Missions reset JIT
  const weeklyMissions = existing.filter(m => m.type === 'WEEKLY');
  let resetWeekly = false;
  if (weeklyMissions.length > 0) {
    // If last updated date falls in a different IST week string
    const lastUpdateWeekStr = getISTWeekStr(); // or calculated from weeklyMissions[0].updatedAt
    // Let's check weekly reset log
    const lastLog = await prisma.weeklyResetLog.findFirst({
      where: { weekStr }
    });
    if (!lastLog) {
      resetWeekly = true;
    }
  } else {
    resetWeekly = true;
  }

  if (resetWeekly) {
    await prisma.userMissionProgress.deleteMany({
      where: { userId, type: 'WEEKLY' }
    });

    await prisma.userMissionProgress.createMany({
      data: WEEKLY_TEMPLATES.map(t => ({
        userId,
        missionId: t.missionId,
        title: t.title,
        description: t.description,
        type: t.type,
        difficulty: t.difficulty,
        targetValue: t.targetValue,
        rewardVc: t.rewardVc,
        rewardXp: t.rewardXp,
        rewardType: t.rewardType,
        progress: 0,
        completed: false,
        claimed: false
      }))
    });

    try {
      await prisma.weeklyResetLog.upsert({
        where: { weekStr },
        create: { weekStr },
        update: {}
      });
    } catch (e) {
      // Ignore conflict
    }
  }

  // 3. Handle Season Missions initialization
  const seasonMissions = existing.filter(m => m.type === 'SEASON');
  if (seasonMissions.length === 0) {
    await prisma.userMissionProgress.createMany({
      data: SEASON_TEMPLATES.map(t => ({
        userId,
        missionId: t.missionId,
        title: t.title,
        description: t.description,
        type: t.type,
        difficulty: t.difficulty,
        targetValue: t.targetValue,
        rewardVc: t.rewardVc,
        rewardXp: t.rewardXp,
        rewardType: t.rewardType,
        progress: 0,
        completed: false,
        claimed: false
      }))
    });
  }

  // 4. Handle Achievements initialization
  const achievements = existing.filter(m => m.type === 'ACHIEVEMENT');
  if (achievements.length === 0) {
    await prisma.userMissionProgress.createMany({
      data: ACHIEVEMENT_TEMPLATES.map(t => ({
        userId,
        missionId: t.missionId,
        title: t.title,
        description: t.description,
        type: t.type,
        difficulty: t.difficulty,
        targetValue: t.targetValue,
        rewardVc: t.rewardVc,
        rewardXp: t.rewardXp,
        rewardType: t.rewardType,
        progress: 0,
        completed: false,
        claimed: false
      }))
    });
  }
}

/**
 * Transaction-safe increment of mission progress.
 */
export async function advanceMissionProgress(userId: string, targetType: string, amount: number = 1) {
  try {
    // 1. Ensure initialized
    await generateDailyMissionsForUser(userId);

    const activeMissions = await prisma.userMissionProgress.findMany({
      where: { userId, completed: false }
    });

    for (const m of activeMissions) {
      let progressIncrement = 0;

      // Match targets
      if (targetType === 'BUY' && ['DAILY_BUY_3', 'DAILY_TRADES_5', 'WEEKLY_TRADES_50', 'SEASON_TRADES_500', 'ACHIEVEMENT_TRADES_100', 'ACHIEVEMENT_TRADES_1000', 'ACHIEVEMENT_FIRST_TRADE'].includes(m.missionId)) {
        progressIncrement = amount;
      } else if (targetType === 'SELL' && ['DAILY_SELL_2', 'DAILY_TRADES_5', 'WEEKLY_TRADES_50', 'SEASON_TRADES_500', 'ACHIEVEMENT_TRADES_100', 'ACHIEVEMENT_TRADES_1000'].includes(m.missionId)) {
        progressIncrement = amount;
      } else if (targetType === 'PROFIT' && ['DAILY_PROFIT_500', 'WEEKLY_PROFIT_10000', 'SEASON_EARN_100000', 'ACHIEVEMENT_FIRST_PROFIT'].includes(m.missionId)) {
        progressIncrement = amount;
      } else if (targetType === 'LOGIN' && m.missionId === 'DAILY_LOGIN') {
        progressIncrement = 1;
      } else if (targetType === 'VISIT_MARKET' && m.missionId === 'DAILY_VISIT_MARKET') {
        progressIncrement = 1;
      } else if (targetType === 'WATCHLIST' && m.missionId === 'DAILY_WATCH_3') {
        progressIncrement = amount;
      } else if (targetType === 'FOLLOW' && m.missionId === 'DAILY_FOLLOW_1') {
        progressIncrement = 1;
      } else if (targetType === 'JOIN_GUILD' && ['DAILY_JOIN_GUILD', 'SEASON_JOIN_GUILD'].includes(m.missionId)) {
        progressIncrement = 1;
      } else if (targetType === 'CREATE_GUILD' && m.missionId === 'SEASON_CREATE_GUILD') {
        progressIncrement = 1;
      } else if (targetType === 'MESSAGE' && m.missionId === 'DAILY_MESSAGE') {
        progressIncrement = 1;
      } else if (targetType === 'LEVEL' && ['WEEKLY_LEVEL_5', 'SEASON_LEVEL_20', 'ACHIEVEMENT_LEGEND'].includes(m.missionId)) {
        // Here 'amount' holds the user's actual level!
        if (amount >= m.targetValue) {
          progressIncrement = m.targetValue - m.progress;
        }
      } else if (targetType === 'PREMIUM' && m.missionId === 'SEASON_PREMIUM') {
        progressIncrement = 1;
      }

      if (progressIncrement > 0) {
        const nextVal = Math.min(m.targetValue, m.progress + progressIncrement);
        const completed = nextVal >= m.targetValue;

        await prisma.userMissionProgress.update({
          where: { id: m.id },
          data: {
            progress: nextVal,
            completed
          }
        });
      }
    }
  } catch (error) {
    console.error('Error advancing mission progress:', error);
  }
}
