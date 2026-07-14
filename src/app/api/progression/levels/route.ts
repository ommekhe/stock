import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

/**
 * GET /api/progression/levels
 * Returns the full level roadmap (1–100) with XP requirements and rewards.
 */
export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const levels = await prisma.levelRequirement.findMany({
      orderBy: { level: 'asc' },
    });

    return NextResponse.json({
      levels: levels.map(l => ({
        level: l.level,
        xpRequired: l.xpRequired,
        xpToNextLevel: l.xpToNextLevel,
        rewards: l.rewardJson ? JSON.parse(l.rewardJson) : [],
      })),
    });
  } catch (error: any) {
    console.error('Progression levels error:', error);
    return NextResponse.json({ error: 'Failed to fetch level roadmap' }, { status: 500 });
  }
}
