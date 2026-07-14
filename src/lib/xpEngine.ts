/**
 * VStock Progression Engine — Trader Score (TS) System
 * =====================================================
 * Single source of truth for ALL Trader Score (TS) operations.
 * Every TS award in the entire application must go through awardXp().
 * No page, route, or service should directly modify UserProfile.xp or UserProgression.
 *
 * Terminology: XP = Trader Score (TS) internally. DB columns keep "xp" naming.
 * Displayed as: +8 TS · 4,285 / 4,800 TS · Today's TS · Lifetime TS
 *
 * Usage:
 *   import { awardXp, XpAction } from '@/lib/xpEngine';
 *   const result = await awardXp({ userId, action: XpAction.TRADE_PROFITABLE, reason: 'Profitable trade' });
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────────────────────────
// XP Action Types
// ─────────────────────────────────────────────────────────────────────────────

export enum XpAction {
  // Login / Activity
  DAILY_LOGIN          = 'DAILY_LOGIN',          // 50 XP — once per day
  STREAK_BONUS         = 'STREAK_BONUS',          // 25 XP per streak day above 2
  PROFILE_COMPLETE     = 'PROFILE_COMPLETE',      // 100 XP — once per user

  // Trading
  TRADE_FIRST          = 'TRADE_FIRST',           // 200 XP — once per user lifetime
  TRADE_BUY            = 'TRADE_BUY',             // 8 XP — capped 10/day
  TRADE_SELL           = 'TRADE_SELL',            // 8 XP — capped 10/day
  TRADE_PROFITABLE     = 'TRADE_PROFITABLE',      // 15 XP — capped 15/day (anti-scalp)
  TRADE_HOLDING        = 'TRADE_HOLDING',         // 25 XP — hold >= 24h
  PORTFOLIO_MILESTONE  = 'PORTFOLIO_MILESTONE',   // 150 XP — per portfolio milestone

  // Missions
  MISSION_DAILY        = 'MISSION_DAILY',         // 20–100 XP per mission
  MISSION_WEEKLY       = 'MISSION_WEEKLY',        // 100–300 XP per mission
  MISSION_SEASONAL     = 'MISSION_SEASONAL',      // 300–800 XP per mission
  MISSION_ACHIEVEMENT  = 'MISSION_ACHIEVEMENT',   // 100–10000 XP per achievement

  // Community
  PREDICTION_CORRECT   = 'PREDICTION_CORRECT',    // 80 XP — capped 5/day
  COMMUNITY_POST       = 'COMMUNITY_POST',        // 10 XP — capped 3/day
  COMMUNITY_COMMENT    = 'COMMUNITY_COMMENT',     // 5 XP  — capped 10/day

  // Social
  FRIEND_REFERRAL      = 'FRIEND_REFERRAL',       // 150 XP — per successful referral
  GUILD_EVENT          = 'GUILD_EVENT',           // 50 XP

  // Achievements
  ACHIEVEMENT_UNLOCK   = 'ACHIEVEMENT_UNLOCK',    // 100–500 XP

  // Tournaments
  TOURNAMENT_PARTICIPATE = 'TOURNAMENT_PARTICIPATE', // 100 XP
  TOURNAMENT_WIN         = 'TOURNAMENT_WIN',          // 500 XP

  // Season
  SEASON_COMPLETE      = 'SEASON_COMPLETE',       // 500 XP

  // Admin
  ADMIN_REWARD         = 'ADMIN_REWARD',          // configurable — bypasses caps
}

// ─────────────────────────────────────────────────────────────────────────────
// XP Base Values
// ─────────────────────────────────────────────────────────────────────────────

export const XP_BASE_VALUES: Record<XpAction, number> = {
  [XpAction.DAILY_LOGIN]:            50,
  [XpAction.STREAK_BONUS]:           25,
  [XpAction.PROFILE_COMPLETE]:       100,
  [XpAction.TRADE_FIRST]:            200,
  [XpAction.TRADE_BUY]:              8,
  [XpAction.TRADE_SELL]:             8,
  [XpAction.TRADE_PROFITABLE]:       15,
  [XpAction.TRADE_HOLDING]:          25,
  [XpAction.PORTFOLIO_MILESTONE]:    150,
  [XpAction.MISSION_DAILY]:          50,    // overridden by mission.rewardXp
  [XpAction.MISSION_WEEKLY]:         200,   // overridden
  [XpAction.MISSION_SEASONAL]:       500,   // overridden
  [XpAction.MISSION_ACHIEVEMENT]:    500,   // overridden
  [XpAction.PREDICTION_CORRECT]:     80,
  [XpAction.COMMUNITY_POST]:         10,
  [XpAction.COMMUNITY_COMMENT]:      5,
  [XpAction.FRIEND_REFERRAL]:        150,
  [XpAction.GUILD_EVENT]:            50,
  [XpAction.ACHIEVEMENT_UNLOCK]:     200,
  [XpAction.TOURNAMENT_PARTICIPATE]: 100,
  [XpAction.TOURNAMENT_WIN]:         500,
  [XpAction.SEASON_COMPLETE]:        500,
  [XpAction.ADMIN_REWARD]:           100,
};

// ─────────────────────────────────────────────────────────────────────────────
// Anti-Spam Limits (daily caps per action)
// ─────────────────────────────────────────────────────────────────────────────

interface SpamLimit {
  daily: number;        // max events per day (0 = once-per-lifetime)
  hourly?: number;      // max events per hour
  decayFactor?: number; // per-event XP decay once hourly cap hit
  lifetime?: boolean;   // if true: max 1 event ever per user
}

const SPAM_LIMITS: Partial<Record<XpAction, SpamLimit>> = {
  [XpAction.DAILY_LOGIN]:         { daily: 1 },
  [XpAction.TRADE_FIRST]:         { daily: 0, lifetime: true },
  [XpAction.PROFILE_COMPLETE]:    { daily: 0, lifetime: true },
  [XpAction.TRADE_BUY]:           { daily: 10, hourly: 5 },
  [XpAction.TRADE_SELL]:          { daily: 10, hourly: 5 },
  [XpAction.TRADE_PROFITABLE]:    { daily: 15, hourly: 5, decayFactor: 0.5 },
  [XpAction.PREDICTION_CORRECT]:  { daily: 5 },
  [XpAction.COMMUNITY_POST]:      { daily: 3, hourly: 3 },
  [XpAction.COMMUNITY_COMMENT]:   { daily: 10, hourly: 5 },
};

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface XpAwardParams {
  userId: string;
  action: XpAction;
  referenceId?: string;
  reason: string;
  overrideXp?: number;   // use specific XP amount (admin / mission rewards)
  skipCaps?: boolean;    // admin-only: bypass daily caps
}

export interface XpAwardResult {
  awarded: number;
  denied: boolean;
  deniedReason?: string;
  wasLimited: boolean;
  newLifetimeXp: number;
  newLevel: number;
  previousLevel: number;
  leveledUp: boolean;
  levelUpRewards?: LevelReward[];
  currentXp: number;
  xpToNextLevel: number;
}

export interface LevelReward {
  type: 'VCOINS' | 'TITLE' | 'FRAME' | 'BACKGROUND' | 'BADGE' | 'EFFECT' | 'XP_BOOST';
  value?: number;
  sku?: string;
  description: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Level Formula
// ─────────────────────────────────────────────────────────────────────────────

/**
 * XP required to advance from `level` to `level + 1`.
 * Formula: base * growthFactor^(level - 1)  — exponential curve.
 */
export function xpForLevel(level: number, base = 100, growthFactor = 1.15): number {
  return Math.round(base * Math.pow(growthFactor, level - 1));
}

/**
 * Total (cumulative) lifetime XP required to REACH a given level.
 * Level 1 requires 0 XP.
 */
export function cumulativeXpToReach(targetLevel: number, base = 100, growthFactor = 1.15): number {
  if (targetLevel <= 1) return 0;
  let total = 0;
  for (let l = 1; l < targetLevel; l++) {
    total += xpForLevel(l, base, growthFactor);
  }
  return total;
}

/**
 * Determine the level a user should be at given their lifetime XP.
 */
export function levelFromLifetimeXp(lifetimeXp: number, base = 100, growthFactor = 1.15, maxLevel = 100): number {
  let level = 1;
  let accumulated = 0;
  while (level < maxLevel) {
    const needed = xpForLevel(level, base, growthFactor);
    if (accumulated + needed > lifetimeXp) break;
    accumulated += needed;
    level++;
  }
  return level;
}

/**
 * @deprecated Rank system removed. VStock uses Trader Level only.
 * Kept for backward-compatibility with any imports. Always returns empty string.
 */
export function rankFromLevel(_level: number): string {
  return '';
}

// ─────────────────────────────────────────────────────────────────────────────
// Seed / Regenerate Level Table
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Generate all 100 level requirement rows from ProgressionSettings.
 * Run once at startup or when admin changes formula settings.
 */
export async function regenerateLevelTable(): Promise<void> {
  const settings = await getSettings();
  const { baseXp, growthFactor, maxLevel } = settings;

  const rows = [];
  for (let level = 1; level <= maxLevel; level++) {
    const xpRequired = cumulativeXpToReach(level, baseXp, growthFactor);
    const xpToNextLevel = level < maxLevel ? xpForLevel(level, baseXp, growthFactor) : 0;
    const rewardJson = buildLevelRewardJson(level);
    rows.push({ level, xpRequired, xpToNextLevel, rewardJson });
  }

  // Upsert all rows
  for (const row of rows) {
    await prisma.levelRequirement.upsert({
      where: { level: row.level },
      update: { xpRequired: row.xpRequired, xpToNextLevel: row.xpToNextLevel, rewardJson: row.rewardJson },
      create: {
        level: row.level,
        xpRequired: row.xpRequired,
        xpToNextLevel: row.xpToNextLevel,
        rewardJson: row.rewardJson,
      },
    });
  }
}

/**
 * Build a reward JSON string for a given level.
 * Milestone levels get special rewards.
 */
function buildLevelRewardJson(level: number): string | null {
  const rewards: LevelReward[] = [];

  // Every level: VCoins scaled by level
  const vcReward = 50 + level * 10;
  rewards.push({ type: 'VCOINS', value: vcReward, description: `+${vcReward} VCoins` });

  // Every 5th level: cosmetic unlock
  if (level % 5 === 0) {
    const frameSkus: Record<number, string> = {
      5: 'frame_silver', 10: 'frame_gold', 15: 'frame_platinum',
      20: 'frame_diamond', 25: 'frame_elite', 30: 'frame_master',
      35: 'frame_legend', 40: 'frame_cosmic', 45: 'frame_void',
      50: 'frame_champion', 55: 'frame_galaxy', 60: 'frame_phoenix',
      65: 'frame_nexus', 70: 'frame_titan', 75: 'frame_myth',
      80: 'frame_ascended', 85: 'frame_celestial', 90: 'frame_eternal',
      95: 'frame_genesis', 100: 'frame_overlord',
    };
    if (frameSkus[level]) {
      rewards.push({ type: 'FRAME', sku: frameSkus[level], description: `Unlock ${frameSkus[level].replace('frame_', '').replace('_', ' ')} Frame` });
    }
  }

  // Every 10th level: title
  if (level % 10 === 0) {
    const titles: Record<number, string> = {
      10: 'Market Rookie', 20: 'Rising Trader', 30: 'Stock Veteran',
      40: 'Market Master', 50: 'Trade Legend', 60: 'Grand Analyst',
      70: 'Market Oracle', 80: 'Wall St. Titan', 90: 'Exchange God',
      100: 'VStock Overlord',
    };
    if (titles[level]) {
      rewards.push({ type: 'TITLE', value: level, sku: titles[level], description: `Unlock title: "${titles[level]}"` });
    }
  }

  // Every 25th level: special background
  if (level % 25 === 0) {
    const bgSkus: Record<number, string> = {
      25: 'bg_trading_floor', 50: 'bg_bull_market', 75: 'bg_galaxy_trader', 100: 'bg_vstock_overlord',
    };
    if (bgSkus[level]) {
      rewards.push({ type: 'BACKGROUND', sku: bgSkus[level], description: `Unlock background: ${bgSkus[level]}` });
    }
  }

  return rewards.length ? JSON.stringify(rewards) : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Settings
// ─────────────────────────────────────────────────────────────────────────────

async function getSettings() {
  let settings = await prisma.progressionSettings.findUnique({ where: { id: 'singleton' } });
  if (!settings) {
    settings = await prisma.progressionSettings.create({
      data: { id: 'singleton', baseXp: 100, growthFactor: 1.15, maxLevel: 100, dailyXpCap: 500, weeklyXpCap: 2000, globalMultiplier: 1.0 }
    });
    await regenerateLevelTable();
  }
  return settings;
}

// ─────────────────────────────────────────────────────────────────────────────
// Get or Create UserProgression
// ─────────────────────────────────────────────────────────────────────────────

async function getOrCreateProgression(userId: string) {
  let prog = await prisma.userProgression.findUnique({ where: { userId } });
  if (!prog) {
    // Bootstrap from existing UserProfile data
    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    const settings = await getSettings();
    const existingXp = profile?.xp || 0;
    const calculatedLevel = levelFromLifetimeXp(existingXp, settings.baseXp, settings.growthFactor, settings.maxLevel);
    const levelXpReq = cumulativeXpToReach(calculatedLevel, settings.baseXp, settings.growthFactor);
    const currentXp = existingXp - levelXpReq;
    const xpToNext = calculatedLevel < settings.maxLevel ? xpForLevel(calculatedLevel, settings.baseXp, settings.growthFactor) : 0;

    prog = await prisma.userProgression.create({
      data: {
        userId,
        level: calculatedLevel,
        currentXp: Math.max(0, currentXp),
        lifetimeXp: existingXp,
        xpToNextLevel: xpToNext,
        pendingRewards: '[]',
      }
    });
  }
  return prog;
}

// ─────────────────────────────────────────────────────────────────────────────
// Anti-Spam Check
// ─────────────────────────────────────────────────────────────────────────────

interface AntiSpamResult {
  allowed: boolean;
  multiplier: number;
  deniedReason?: string;
}

async function checkAntiSpam(userId: string, action: XpAction): Promise<AntiSpamResult> {
  const limit = SPAM_LIMITS[action];
  if (!limit) return { allowed: true, multiplier: 1.0 };

  const now = new Date();

  // Lifetime check
  if (limit.lifetime) {
    const count = await prisma.xpEvent.count({
      where: { userId, actionType: action, wasDenied: false }
    });
    if (count >= 1) {
      return { allowed: false, multiplier: 0, deniedReason: `${action} already awarded (lifetime)` };
    }
    return { allowed: true, multiplier: 1.0 };
  }

  // Daily check
  if (limit.daily === 1) {
    const todayStart = new Date(now);
    todayStart.setUTCHours(0, 0, 0, 0);
    const count = await prisma.xpEvent.count({
      where: { userId, actionType: action, wasDenied: false, createdAt: { gte: todayStart } }
    });
    if (count >= 1) {
      return { allowed: false, multiplier: 0, deniedReason: `${action} already claimed today` };
    }
    return { allowed: true, multiplier: 1.0 };
  }

  // Hourly decay
  if (limit.hourly) {
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const hourlyCount = await prisma.xpEvent.count({
      where: { userId, actionType: action, wasDenied: false, createdAt: { gte: hourAgo } }
    });
    if (hourlyCount >= limit.hourly * 2) {
      return { allowed: false, multiplier: 0, deniedReason: `${action} spam limit exceeded` };
    }
    if (hourlyCount >= limit.hourly) {
      const excess = hourlyCount - limit.hourly;
      const mult = Math.max(0.1, 1.0 - (excess * (limit.decayFactor || 0.3)));
      return { allowed: true, multiplier: mult };
    }
  }

  // Daily cap
  if (limit.daily && limit.daily > 1) {
    const todayStart = new Date(now);
    todayStart.setUTCHours(0, 0, 0, 0);
    const dailyCount = await prisma.xpEvent.count({
      where: { userId, actionType: action, wasDenied: false, wasLimited: false, createdAt: { gte: todayStart } }
    });
    if (dailyCount >= limit.daily) {
      return { allowed: false, multiplier: 0, deniedReason: `${action} daily cap (${limit.daily}) reached` };
    }
  }

  return { allowed: true, multiplier: 1.0 };
}

// ─────────────────────────────────────────────────────────────────────────────
// Active Multipliers
// ─────────────────────────────────────────────────────────────────────────────

async function getActiveMultipliers(action: XpAction): Promise<number> {
  const now = new Date();
  const multipliers = await prisma.xpMultiplier.findMany({
    where: {
      isActive: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
      OR: [{ actionType: null }, { actionType: action }],
    }
  });
  // Compound multiplicative
  let combined = 1.0;
  for (const m of multipliers) {
    combined *= m.multiplier;
  }
  return combined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Update Daily / Weekly / Monthly Summaries
// ─────────────────────────────────────────────────────────────────────────────

async function updateSummaries(userId: string, action: XpAction, finalXp: number): Promise<void> {
  const now = new Date();

  // Daily
  const dayStart = new Date(now);
  dayStart.setUTCHours(0, 0, 0, 0);

  const existingDay = await prisma.xpDailySummary.findUnique({
    where: { userId_date: { userId, date: dayStart } }
  });
  if (existingDay) {
    const sources = JSON.parse(existingDay.sourcesJson || '{}');
    sources[action] = (sources[action] || 0) + finalXp;
    await prisma.xpDailySummary.update({
      where: { userId_date: { userId, date: dayStart } },
      data: {
        totalXp: { increment: finalXp },
        eventCount: { increment: 1 },
        sourcesJson: JSON.stringify(sources),
      }
    });
  } else {
    const sources: Record<string, number> = {};
    sources[action] = finalXp;
    await prisma.xpDailySummary.create({
      data: { userId, date: dayStart, totalXp: finalXp, eventCount: 1, sourcesJson: JSON.stringify(sources) }
    });
  }

  // Weekly (Monday)
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 0, 0, 0);
  const day = weekStart.getUTCDay();
  const diff = (day === 0 ? -6 : 1 - day);
  weekStart.setUTCDate(weekStart.getUTCDate() + diff);

  await prisma.xpWeeklySummary.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    update: { totalXp: { increment: finalXp }, eventCount: { increment: 1 } },
    create: { userId, weekStart, totalXp: finalXp, eventCount: 1 }
  });

  // Monthly (1st of month)
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  await prisma.xpMonthlySummary.upsert({
    where: { userId_monthStart: { userId, monthStart } },
    update: { totalXp: { increment: finalXp }, eventCount: { increment: 1 } },
    create: { userId, monthStart, totalXp: finalXp, eventCount: 1 }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync UserProfile mirror fields
// ─────────────────────────────────────────────────────────────────────────────

async function syncProfileMirror(userId: string, level: number, lifetimeXp: number): Promise<void> {
  await prisma.userProfile.updateMany({
    where: { userId },
    data: { level, xp: lifetimeXp }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Level Up Processing
// ─────────────────────────────────────────────────────────────────────────────

async function processLevelUps(
  userId: string,
  progression: { level: number; currentXp: number; lifetimeXp: number; xpToNextLevel: number },
  settings: { baseXp: number; growthFactor: number; maxLevel: number }
): Promise<{ newProgression: typeof progression; leveledUp: boolean; rewards: LevelReward[]; newLevels: number[] }> {
  let { level, currentXp, lifetimeXp, xpToNextLevel } = progression;
  let leveledUp = false;
  const rewards: LevelReward[] = [];
  const newLevels: number[] = [];

  while (currentXp >= xpToNextLevel && level < settings.maxLevel && xpToNextLevel > 0) {
    const fromLevel = level;
    currentXp -= xpToNextLevel;
    level++;
    leveledUp = true;
    newLevels.push(level);

    // Fetch reward for new level
    const levelReq = await prisma.levelRequirement.findUnique({ where: { level } });
    const rewardJson = levelReq?.rewardJson || null;
    const levelRewards: LevelReward[] = rewardJson ? JSON.parse(rewardJson) : [];
    rewards.push(...levelRewards);

    // Log level up event
    await prisma.levelUpEvent.create({
      data: {
        userId,
        fromLevel,
        toLevel: level,
        xpAtLevelUp: lifetimeXp,
        rewardJson: rewardJson,
      }
    });

    // Award VCoin rewards immediately
    for (const reward of levelRewards) {
      if (reward.type === 'VCOINS' && reward.value) {
        await prisma.userWallet.updateMany({
          where: { userId },
          data: { balance: { increment: reward.value } }
        });
      }
    }

    // Publish level up to activity feed
    await prisma.activityFeed.create({
      data: {
        userId,
        type: 'LEVEL_UP',
        content: `reached Trader Level ${level}!`,
      }
    });

    // Next level XP
    xpToNextLevel = level < settings.maxLevel ? xpForLevel(level, settings.baseXp, settings.growthFactor) : 0;
  }

  return {
    newProgression: { level, currentXp, lifetimeXp, xpToNextLevel },
    leveledUp,
    rewards,
    newLevels,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN: awardXp()
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Award XP to a user for a given action.
 * This is the ONLY function that should be called to grant XP anywhere in the app.
 */
export async function awardXp(params: XpAwardParams): Promise<XpAwardResult> {
  const { userId, action, referenceId, reason, overrideXp, skipCaps = false } = params;

  // 1. Get settings
  const settings = await getSettings();

  // 2. Anti-spam check (unless admin override)
  let spamResult: AntiSpamResult = { allowed: true, multiplier: 1.0 };
  if (!skipCaps) {
    spamResult = await checkAntiSpam(userId, action);
    if (!spamResult.allowed) {
      // Log denied event
      await prisma.xpEvent.create({
        data: {
          userId,
          actionType: action,
          baseXp: overrideXp || XP_BASE_VALUES[action] || 0,
          multiplier: 0,
          finalXp: 0,
          referenceId: referenceId || null,
          reason,
          wasDenied: true,
          wasLimited: false,
        }
      });
      const prog = await getOrCreateProgression(userId);
      return {
        awarded: 0,
        denied: true,
        deniedReason: spamResult.deniedReason,
        wasLimited: false,
        newLifetimeXp: prog.lifetimeXp,
        newLevel: prog.level,
        previousLevel: prog.level,
        leveledUp: false,
        currentXp: prog.currentXp,
        xpToNextLevel: prog.xpToNextLevel,
      };
    }
  }

  // 3. Determine base XP
  const baseXp = overrideXp !== undefined ? overrideXp : (XP_BASE_VALUES[action] || 0);

  // 4. Apply spam decay multiplier + active event multipliers + global
  let multiplier = spamResult.multiplier;
  if (!skipCaps) {
    const activeMultiplier = await getActiveMultipliers(action);
    multiplier *= activeMultiplier * settings.globalMultiplier;
  } else {
    multiplier = settings.globalMultiplier;
  }
  const rawXp = Math.round(baseXp * multiplier);

  // 5. Daily cap enforcement
  let finalXp = rawXp;
  let wasLimited = false;
  if (!skipCaps && settings.dailyXpCap > 0) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todaySummary = await prisma.xpDailySummary.findUnique({
      where: { userId_date: { userId, date: todayStart } }
    });
    const todayXp = todaySummary?.totalXp || 0;
    if (todayXp >= settings.dailyXpCap) {
      // Already hit cap
      await prisma.xpEvent.create({
        data: { userId, actionType: action, baseXp, multiplier, finalXp: 0, referenceId: referenceId || null, reason, wasDenied: true, wasLimited: true }
      });
      const prog = await getOrCreateProgression(userId);
      return {
        awarded: 0, denied: true, deniedReason: 'Daily XP cap reached',
        wasLimited: true, newLifetimeXp: prog.lifetimeXp, newLevel: prog.level,
        previousLevel: prog.level, leveledUp: false, currentXp: prog.currentXp, xpToNextLevel: prog.xpToNextLevel
      };
    }
    if (todayXp + rawXp > settings.dailyXpCap) {
      finalXp = settings.dailyXpCap - todayXp;
      wasLimited = true;
    }
  }

  if (finalXp <= 0) {
    const prog = await getOrCreateProgression(userId);
    return {
      awarded: 0, denied: true, deniedReason: 'XP reduced to zero after multipliers',
      wasLimited, newLifetimeXp: prog.lifetimeXp, newLevel: prog.level,
      previousLevel: prog.level, leveledUp: false, currentXp: prog.currentXp, xpToNextLevel: prog.xpToNextLevel
    };
  }

  // 6. Get/create progression record
  let prog = await getOrCreateProgression(userId);
  const previousLevel = prog.level;

  // 7. Update lifetime XP
  const newLifetimeXp = prog.lifetimeXp + finalXp;
  let newCurrentXp = prog.currentXp + finalXp;
  const partialProg = { level: prog.level, currentXp: newCurrentXp, lifetimeXp: newLifetimeXp, xpToNextLevel: prog.xpToNextLevel };

  // 8. Process level ups
  const { newProgression, leveledUp, rewards } = await processLevelUps(userId, partialProg, settings);

  // 9. Persist UserProgression
  await prisma.userProgression.update({
    where: { userId },
    data: {
      level: newProgression.level,
      currentXp: newProgression.currentXp,
      lifetimeXp: newProgression.lifetimeXp,
      xpToNextLevel: newProgression.xpToNextLevel,
      lastLevelUpAt: leveledUp ? new Date() : undefined,
    }
  });

  // 10. Mirror to UserProfile
  await syncProfileMirror(userId, newProgression.level, newLifetimeXp);

  // 11. Log XP event
  await prisma.xpEvent.create({
    data: {
      userId,
      actionType: action,
      baseXp,
      multiplier,
      finalXp,
      referenceId: referenceId || null,
      reason,
      wasDenied: false,
      wasLimited,
    }
  });

  // 12. Update daily/weekly/monthly summaries
  await updateSummaries(userId, action, finalXp);

  return {
    awarded: finalXp,
    denied: false,
    wasLimited,
    newLifetimeXp,
    newLevel: newProgression.level,
    previousLevel,
    leveledUp,
    levelUpRewards: leveledUp ? rewards : undefined,
    currentXp: newProgression.currentXp,
    xpToNextLevel: newProgression.xpToNextLevel,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Sync existing user progression (migration helper)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Force-recalculate a user's level from their lifetime XP.
 * Use after schema migration to bootstrap existing users.
 */
export async function syncProgression(userId: string): Promise<void> {
  const prog = await getOrCreateProgression(userId);
  const settings = await getSettings();
  const correctLevel = levelFromLifetimeXp(prog.lifetimeXp, settings.baseXp, settings.growthFactor, settings.maxLevel);
  const levelXpRequired = cumulativeXpToReach(correctLevel, settings.baseXp, settings.growthFactor);
  const correctCurrentXp = prog.lifetimeXp - levelXpRequired;
  const xpToNext = correctLevel < settings.maxLevel ? xpForLevel(correctLevel, settings.baseXp, settings.growthFactor) : 0;
  await prisma.userProgression.update({
    where: { userId },
    data: { level: correctLevel, currentXp: Math.max(0, correctCurrentXp), xpToNextLevel: xpToNext }
  });
  await syncProfileMirror(userId, correctLevel, prog.lifetimeXp);
}

// ─────────────────────────────────────────────────────────────────────────────
// Progression Data for API responses
// ─────────────────────────────────────────────────────────────────────────────

export interface ProgressionData {
  level: number;
  currentXp: number;
  lifetimeXp: number;
  xpToNextLevel: number;
  progressPercent: number;
  lastLevelUpAt: Date | null;
  todayXp: number;
  weeklyXp: number;
  monthlyXp: number;
  recentEvents: Array<{
    action: string;
    finalXp: number;
    reason: string;
    createdAt: Date;
    wasDenied: boolean;
  }>;
  nextLevelReward: LevelReward[] | null;
  xpBySource: Record<string, number>;
}

export async function getProgressionData(userId: string): Promise<ProgressionData> {
  const prog = await getOrCreateProgression(userId);
  const now = new Date();

  // Today summary
  const todayStart = new Date(now);
  todayStart.setUTCHours(0, 0, 0, 0);
  const todaySummary = await prisma.xpDailySummary.findUnique({
    where: { userId_date: { userId, date: todayStart } }
  });

  // Weekly summary
  const weekStart = new Date(now);
  weekStart.setUTCHours(0, 0, 0, 0);
  const day = weekStart.getUTCDay();
  weekStart.setUTCDate(weekStart.getUTCDate() + (day === 0 ? -6 : 1 - day));
  const weeklySummary = await prisma.xpWeeklySummary.findUnique({
    where: { userId_weekStart: { userId, weekStart } }
  });

  // Monthly summary
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const monthlySummary = await prisma.xpMonthlySummary.findUnique({
    where: { userId_monthStart: { userId, monthStart } }
  });

  // Recent events
  const recentEvents = await prisma.xpEvent.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 15,
  });

  // Next level reward
  const nextLevel = prog.level + 1;
  const nextLevelReq = await prisma.levelRequirement.findUnique({ where: { level: nextLevel } });
  const nextLevelReward = nextLevelReq?.rewardJson ? JSON.parse(nextLevelReq.rewardJson) : null;

  const progressPercent = prog.xpToNextLevel > 0
    ? Math.min(100, Math.round((prog.currentXp / prog.xpToNextLevel) * 100))
    : 100;

  return {
    level: prog.level,
    currentXp: prog.currentXp,
    lifetimeXp: prog.lifetimeXp,
    xpToNextLevel: prog.xpToNextLevel,
    progressPercent,
    lastLevelUpAt: prog.lastLevelUpAt,
    todayXp: todaySummary?.totalXp || 0,
    weeklyXp: weeklySummary?.totalXp || 0,
    monthlyXp: monthlySummary?.totalXp || 0,
    recentEvents: recentEvents.map(e => ({
      action: e.actionType,
      finalXp: e.finalXp,
      reason: e.reason,
      createdAt: e.createdAt,
      wasDenied: e.wasDenied,
    })),
    nextLevelReward,
    xpBySource: todaySummary ? JSON.parse(todaySummary.sourcesJson || '{}') : {},
  };
}
