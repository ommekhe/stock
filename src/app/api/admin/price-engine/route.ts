import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, VolatilityProfileName, LiquidityProfileName } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const engines = await prisma.marketEngine.findMany({
      orderBy: { name: 'asc' }
    });

    const assets = await prisma.asset.findMany({
      include: {
        volatilityProfile: true,
        liquidityProfile: true,
        statistics: true
      },
      orderBy: { symbol: 'asc' }
    });

    return NextResponse.json({ engines, assets });
  } catch (error: any) {
    console.error('Fetch price engine configs error:', error);
    return NextResponse.json({ error: 'Server error retrieving configs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const payload = getAuthenticatedUser(req);
    if (!payload) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    if (action === 'TOGGLE_ENGINE') {
      const { engineId, isEnabled } = body;
      const updated = await prisma.marketEngine.update({
        where: { id: engineId },
        data: { isEnabled }
      });
      return NextResponse.json({ success: true, message: `Engine ${updated.name} enabled set to ${updated.isEnabled}` });
    }

    if (action === 'UPDATE_ASSET_PROFILES') {
      const { assetId, volatilityProfile, liquidityProfile } = body;

      // Volatility profile mapping
      let volValue = 0.03;
      if (volatilityProfile === VolatilityProfileName.LOW) volValue = 0.01;
      if (volatilityProfile === VolatilityProfileName.HIGH) volValue = 0.08;

      // Liquidity profile mapping
      let liqMultiplier = 1.0;
      if (liquidityProfile === LiquidityProfileName.LOW) liqMultiplier = 1.5;
      if (liquidityProfile === LiquidityProfileName.HIGH) liqMultiplier = 0.5;

      await prisma.$transaction([
        prisma.volatilityProfile.upsert({
          where: { assetId },
          update: { profile: volatilityProfile, indexValue: volValue },
          create: { assetId, profile: volatilityProfile, indexValue: volValue }
        }),
        prisma.liquidityProfile.upsert({
          where: { assetId },
          update: { profile: liquidityProfile, multiplier: liqMultiplier },
          create: { assetId, profile: liquidityProfile, multiplier: liqMultiplier }
        })
      ]);

      return NextResponse.json({ success: true, message: 'Successfully updated asset profiles' });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Update price engine API error:', error);
    return NextResponse.json({ error: error.message || 'Server error saving config' }, { status: 500 });
  }
}
