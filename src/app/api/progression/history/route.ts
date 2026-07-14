import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * GET /api/progression/history
 * Returns paginated XP event history for the authenticated user.
 * Query params: ?page=1&limit=20&action=TRADE_PROFITABLE
 */
export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get('page') || '1');
    const limit = Math.min(50, parseInt(url.searchParams.get('limit') || '20'));
    const actionFilter = url.searchParams.get('action') || undefined;

    const skip = (page - 1) * limit;

    const where: any = { userId: payload.userId };
    if (actionFilter) where.actionType = actionFilter;

    const [events, total] = await Promise.all([
      prisma.xpEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.xpEvent.count({ where }),
    ]);

    return NextResponse.json({
      events: events.map(e => ({
        id: e.id,
        action: e.actionType,
        baseXp: e.baseXp,
        multiplier: e.multiplier,
        finalXp: e.finalXp,
        reason: e.reason,
        referenceId: e.referenceId,
        wasLimited: e.wasLimited,
        wasDenied: e.wasDenied,
        createdAt: e.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error: any) {
    console.error('Progression history error:', error);
    return NextResponse.json({ error: 'Failed to fetch XP history' }, { status: 500 });
  }
}
