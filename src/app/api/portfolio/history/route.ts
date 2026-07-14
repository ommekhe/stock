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

    const { searchParams } = new URL(req.url);
    const range = searchParams.get('range') || '1d';

    const now = new Date();
    let since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    if (range === '1w') {
      since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === '1m') {
      since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (range === '3m') {
      since = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    } else if (range === 'all') {
      since = new Date(0);
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: { wallet: true }
    });

    if (!user || !user.wallet) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const snapshots = await prisma.portfolioSnapshot.findMany({
      where: {
        userId: payload.userId,
        timestamp: { gte: since }
      },
      orderBy: { timestamp: 'asc' }
    });

    const holdings = await prisma.holding.findMany({
      where: { userId: payload.userId },
      include: { asset: true }
    });
    let holdingsValue = 0;
    for (const h of holdings) {
      holdingsValue += h.quantity * h.asset.currentPrice;
    }
    const currentNetWorth = user.wallet.balance + holdingsValue;

    const points = [];

    if (snapshots.length === 0) {
      points.push({
        timestamp: user.createdAt.toISOString(),
        value: currentNetWorth
      });
      points.push({
        timestamp: now.toISOString(),
        value: currentNetWorth
      });
    } else {
      for (const s of snapshots) {
        points.push({
          timestamp: s.timestamp.toISOString(),
          value: s.totalNetWorth
        });
      }
      points.push({
        timestamp: now.toISOString(),
        value: currentNetWorth
      });
    }

    return NextResponse.json({ points });
  } catch (error: any) {
    console.error('Portfolio history fetch error:', error);
    return NextResponse.json({ error: 'Failed to retrieve portfolio history' }, { status: 500 });
  }
}
