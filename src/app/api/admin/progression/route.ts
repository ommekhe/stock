import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { awardXp, XpAction, regenerateLevelTable } from '@/lib/xpEngine';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * POST /api/admin/progression
 * Admin-only endpoint for progression management.
 * Actions: update_settings | award_xp | create_multiplier | regenerate_levels
 */
export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Verify admin
    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'update_settings') {
      const { baseXp, growthFactor, maxLevel, dailyXpCap, weeklyXpCap, globalMultiplier } = body;
      const updated = await prisma.progressionSettings.upsert({
        where: { id: 'singleton' },
        update: {
          ...(baseXp !== undefined && { baseXp }),
          ...(growthFactor !== undefined && { growthFactor }),
          ...(maxLevel !== undefined && { maxLevel }),
          ...(dailyXpCap !== undefined && { dailyXpCap }),
          ...(weeklyXpCap !== undefined && { weeklyXpCap }),
          ...(globalMultiplier !== undefined && { globalMultiplier }),
        },
        create: {
          id: 'singleton',
          baseXp: baseXp ?? 100,
          growthFactor: growthFactor ?? 1.15,
          maxLevel: maxLevel ?? 100,
          dailyXpCap: dailyXpCap ?? 500,
          weeklyXpCap: weeklyXpCap ?? 2000,
          globalMultiplier: globalMultiplier ?? 1.0,
        }
      });
      return NextResponse.json({ message: 'Settings updated', settings: updated });
    }

    if (action === 'regenerate_levels') {
      await regenerateLevelTable();
      const count = await prisma.levelRequirement.count();
      return NextResponse.json({ message: `Level table regenerated`, count });
    }

    if (action === 'award_xp') {
      const { targetUserId, xpAmount, reason } = body;
      if (!targetUserId || !xpAmount || !reason) {
        return NextResponse.json({ error: 'targetUserId, xpAmount, reason required' }, { status: 400 });
      }
      const result = await awardXp({
        userId: targetUserId,
        action: XpAction.ADMIN_REWARD,
        reason: `[ADMIN] ${reason}`,
        overrideXp: xpAmount,
        skipCaps: true,
      });
      return NextResponse.json({ message: 'XP awarded', result });
    }

    if (action === 'create_multiplier') {
      const { name, multiplier, actionType, startsAt, endsAt } = body;
      if (!name || !multiplier || !startsAt || !endsAt) {
        return NextResponse.json({ error: 'name, multiplier, startsAt, endsAt required' }, { status: 400 });
      }
      const mult = await prisma.xpMultiplier.upsert({
        where: { name },
        update: { multiplier, actionType: actionType || null, startsAt: new Date(startsAt), endsAt: new Date(endsAt), isActive: true },
        create: { name, multiplier, actionType: actionType || null, startsAt: new Date(startsAt), endsAt: new Date(endsAt) }
      });
      return NextResponse.json({ message: 'Multiplier created', multiplier: mult });
    }

    if (action === 'get_settings') {
      const settings = await prisma.progressionSettings.findUnique({ where: { id: 'singleton' } });
      const multipliers = await prisma.xpMultiplier.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
      return NextResponse.json({ settings, multipliers });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Admin progression error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Admin access required' }, { status: 403 });

    const settings = await prisma.progressionSettings.findUnique({ where: { id: 'singleton' } });
    const multipliers = await prisma.xpMultiplier.findMany({ orderBy: { createdAt: 'desc' } });
    const levelCount = await prisma.levelRequirement.count();

    return NextResponse.json({ settings, multipliers, levelCount });
  } catch (error: any) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
