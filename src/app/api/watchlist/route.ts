import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const items = await prisma.assetWatch.findMany({
      where: { userId: payload.userId },
      include: {
        asset: {
          include: {
            statistics: true
          }
        }
      }
    });

    return NextResponse.json({
      success: true,
      watchlist: items.map((i: any) => ({
        ...i.asset,
        dailyChange: i.asset.statistics?.dailyChange || 0.0
      }))
    });
  } catch (error: any) {
    console.error('Fetch watchlist error:', error);
    return NextResponse.json({ error: 'Server error retrieving watchlist' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { assetId } = await req.json();
    if (!assetId) {
      return NextResponse.json({ error: 'Asset ID is required' }, { status: 400 });
    }

    const existing = await prisma.assetWatch.findUnique({
      where: {
        userId_assetId: {
          userId: payload.userId,
          assetId
        }
      }
    });

    if (existing) {
      // Remove from watchlist
      await prisma.assetWatch.delete({
        where: { id: existing.id }
      });
      return NextResponse.json({
        success: true,
        watched: false,
        message: 'Asset removed from watchlist'
      });
    } else {
      // Add to watchlist
      await prisma.assetWatch.create({
        data: {
          userId: payload.userId,
          assetId
        }
      });

      const { advanceMissionProgress } = await import('@/lib/missions');
      await advanceMissionProgress(payload.userId, 'WATCHLIST', 1);

      return NextResponse.json({
        success: true,
        watched: true,
        message: 'Asset added to watchlist'
      });
    }
  } catch (error: any) {
    console.error('Toggle watchlist error:', error);
    return NextResponse.json({ error: 'Server error toggling watchlist' }, { status: 500 });
  }
}
