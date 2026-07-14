import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getAuthenticatedUser } from '@/lib/auth';

const prisma = new PrismaClient();

export async function GET(req: NextRequest) {
  try {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let config = await prisma.marketConfig.findFirst();
    if (!config) {
      config = await prisma.marketConfig.create({
        data: {
          name: 'System Configuration',
          botsActive: true,
          botAggressiveness: 0.5,
          mmActive: true,
          mmLiquidityTarget: 0.05,
          isPaused: false
        }
      });
    }

    // Compile active stats
    const totalBotsCount = await prisma.user.count({
      where: { botProfile: { isNot: null } }
    });

    const activeBotsCount = await prisma.user.count({
      where: { botProfile: { isNot: null }, status: 'ACTIVE' }
    });

    const botWalletSum = await prisma.userWallet.aggregate({
      where: { user: { botProfile: { isNot: null } } },
      _sum: { balance: true }
    });

    const botHoldings = await prisma.holding.findMany({
      where: { user: { botProfile: { isNot: null } } },
      include: { asset: { include: { statistics: true } } }
    });

    let botHoldingsVal = 0;
    for (const h of botHoldings) {
      botHoldingsVal += h.quantity * (h.asset.statistics?.currentPrice || 0);
    }

    return NextResponse.json({
      config,
      stats: {
        totalBots: totalBotsCount,
        activeBots: activeBotsCount,
        botCash: botWalletSum._sum.balance || 0,
        botHoldingsValue: botHoldingsVal
      }
    });
  } catch (error) {
    console.error('Error fetching admin simulation settings:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = getAuthenticatedUser(req);
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const user = await prisma.user.findUnique({ where: { id: auth.userId } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const { botsActive, botAggressiveness, mmActive, mmLiquidityTarget } = body;

    let config = await prisma.marketConfig.findFirst();
    if (!config) {
      config = await prisma.marketConfig.create({
        data: {
          name: 'System Configuration',
          botsActive: botsActive !== undefined ? botsActive : true,
          botAggressiveness: botAggressiveness !== undefined ? parseFloat(botAggressiveness) : 0.5,
          mmActive: mmActive !== undefined ? mmActive : true,
          mmLiquidityTarget: mmLiquidityTarget !== undefined ? parseFloat(mmLiquidityTarget) : 0.05,
          isPaused: false
        }
      });
    } else {
      config = await prisma.marketConfig.update({
        where: { id: config.id },
        data: {
          botsActive: botsActive !== undefined ? botsActive : config.botsActive,
          botAggressiveness: botAggressiveness !== undefined ? parseFloat(botAggressiveness) : config.botAggressiveness,
          mmActive: mmActive !== undefined ? mmActive : config.mmActive,
          mmLiquidityTarget: mmLiquidityTarget !== undefined ? parseFloat(mmLiquidityTarget) : config.mmLiquidityTarget
        }
      });
    }

    return NextResponse.json({ success: true, config });
  } catch (error: any) {
    console.error('Error updating admin simulation settings:', error);
    return NextResponse.json({ error: error.message || 'Server error saving settings' }, { status: 500 });
  }
}
