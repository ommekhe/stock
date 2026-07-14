import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, AssetStatus, AuditCategory } from '@prisma/client';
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

    const trades = await prisma.trade.findMany({
      include: {
        buyOrder: {
          include: {
            user: { include: { profile: true } },
            asset: true
          }
        },
        sellOrder: {
          include: {
            user: { include: { profile: true } }
          }
        }
      },
      orderBy: { timestamp: 'desc' },
      take: 50
    });

    const mappedTrades = trades.map((t: any) => ({
      id: t.id,
      symbol: t.buyOrder?.asset?.symbol || 'GLOBAL',
      price: t.price,
      quantity: t.quantity,
      timestamp: t.timestamp,
      buyer: t.buyOrder?.user?.profile?.username || 'Trader',
      seller: t.sellOrder?.user?.profile?.username || 'Trader'
    }));

    const users = await prisma.user.findMany({
      include: { profile: true },
      orderBy: { profile: { level: 'desc' } },
      take: 20
    });

    const mappedUsers = users.map((u: any) => ({
      id: u.id,
      email: u.email,
      username: u.profile?.username || 'Trader',
      level: u.profile?.level || 1,
      rank: u.profile?.rank || 'Bronze V'
    }));

    // Calculate total platform statistics (house profit metrics)
    const allTrades = await prisma.trade.findMany({
      select: {
        price: true,
        quantity: true
      }
    });

    let totalVolumeTraded = 0;
    let totalBrokerageCollected = 0;

    for (const t of allTrades) {
      const tradeValue = t.price * t.quantity;
      totalVolumeTraded += tradeValue;
      totalBrokerageCollected += tradeValue * 0.002;
    }

    return NextResponse.json({ 
      trades: mappedTrades, 
      users: mappedUsers,
      totalVolumeTraded: parseFloat(totalVolumeTraded.toFixed(2)),
      totalBrokerageCollected: parseFloat(totalBrokerageCollected.toFixed(2)),
      totalTradesCount: allTrades.length
    });
  } catch (error: any) {
    console.error('Retrieve admin statistics error:', error);
    return NextResponse.json({ error: 'Server error retrieving admin logs' }, { status: 500 });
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

    if (action === 'INSERT_NEWS') {
      const { assetId, title, content, impact, sentiment } = body;

      const news = await prisma.$transaction(async (tx) => {
        const story = await tx.newsStory.create({
          data: {
            title,
            content,
            impact: impact || 'NEUTRAL',
            source: 'Admin Manual Override'
          }
        });

        await tx.newsAssetTag.create({
          data: {
            newsId: story.id,
            assetId
          }
        });

        // Update asset sentiment
        await tx.assetSentiment.upsert({
          where: { assetId },
          create: {
            assetId,
            bullishScore: parseFloat(sentiment) >= 0 ? parseFloat(sentiment) : 0,
            bearishScore: parseFloat(sentiment) < 0 ? Math.abs(parseFloat(sentiment)) : 0
          },
          update: {
            bullishScore: parseFloat(sentiment) >= 0 ? parseFloat(sentiment) : 0,
            bearishScore: parseFloat(sentiment) < 0 ? Math.abs(parseFloat(sentiment)) : 0
          }
        });

        return story;
      });

      return NextResponse.json({ success: true, message: 'News injected successfully', news });
    }

    if (action === 'RESET_SEASON') {
      const users = await prisma.user.findMany();
      await prisma.$transaction(async (tx) => {
        for (const u of users) {
          await tx.userWallet.update({
            where: { userId: u.id },
            data: { balance: 499.0, lockedBalance: 0.0 }
          });

          await tx.userProfile.update({
            where: { userId: u.id },
            data: { xp: 0, level: 1, rank: 'Bronze V' }
          });
        }

        await tx.holding.deleteMany({});
        await tx.trade.deleteMany({});
        await tx.predictionData.deleteMany({});
        await tx.communityComment.deleteMany({});
        await tx.communityPost.deleteMany({});
      });

      return NextResponse.json({ success: true, message: 'Season reset simulated successfully. Fresh start enabled!' });
    }

    if (action === 'STOCK_SPLIT') {
      const { assetId, ratio } = body;
      const parsedRatio = parseFloat(ratio);
      if (isNaN(parsedRatio) || parsedRatio <= 0) {
        return NextResponse.json({ error: 'Invalid split ratio' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        const stats = await tx.assetStatistic.findUnique({
          where: { assetId }
        });
        const asset = await tx.asset.findUnique({
          where: { id: assetId }
        });
        if (!asset || !stats) throw new Error('Asset or asset statistics not found');

        const newPrice = stats.currentPrice / parsedRatio;
        const newOutstanding = asset.outstandingShares * parsedRatio;
        const newPublicFloat = asset.publicFloat * parsedRatio;
        const newLockedReserve = asset.lockedReserve * parsedRatio;

        // 2. Update asset metrics
        await tx.asset.update({
          where: { id: assetId },
          data: {
            outstandingShares: parseFloat(newOutstanding.toFixed(4)),
            publicFloat: parseFloat(newPublicFloat.toFixed(4)),
            lockedReserve: parseFloat(newLockedReserve.toFixed(4))
          }
        });

        await tx.assetStatistic.update({
          where: { assetId },
          data: {
            currentPrice: parseFloat(newPrice.toFixed(4)),
            openPrice: parseFloat((stats.openPrice / parsedRatio).toFixed(4)),
            highPrice: parseFloat((stats.highPrice / parsedRatio).toFixed(4)),
            lowPrice: parseFloat((stats.lowPrice / parsedRatio).toFixed(4)),
            previousClose: parseFloat((stats.previousClose / parsedRatio).toFixed(4)),
            marketCap: parseFloat((newPrice * newOutstanding).toFixed(2))
          }
        });

        // 3. Update holdings
        const holdings = await tx.holding.findMany({
          where: { assetId }
        });

        for (const h of holdings) {
          await tx.holding.update({
            where: { id: h.id },
            data: {
              quantity: h.quantity * parsedRatio,
              averagePrice: h.averagePrice / parsedRatio
            }
          });
        }

        // 4. Update asset price history
        const history = await tx.assetPriceHistory.findMany({
          where: { assetId }
        });

        for (const hist of history) {
          await tx.assetPriceHistory.update({
            where: { id: hist.id },
            data: {
              price: parseFloat((hist.price / parsedRatio).toFixed(4))
            }
          });
        }
      });

      return NextResponse.json({ success: true, message: `Successfully executed stock split (ratio ${parsedRatio}:1)` });
    }

    if (action === 'PAUSE_ENGINE') {
      await prisma.marketConfig.updateMany({
        data: { isPaused: true }
      });
      return NextResponse.json({ success: true, message: 'Market Engine paused successfully' });
    }

    if (action === 'RESUME_ENGINE') {
      await prisma.marketConfig.updateMany({
        data: { isPaused: false }
      });
      return NextResponse.json({ success: true, message: 'Market Engine resumed successfully' });
    }

    if (action === 'ADJUST_VOLATILITY') {
      const { assetId, volatility } = body;
      await prisma.assetStatistic.update({
        where: { assetId },
        data: { volatility: parseFloat(volatility) }
      });
      return NextResponse.json({ success: true, message: `Updated volatility to ${volatility}` });
    }

    if (action === 'FREEZE_ASSET') {
      const { assetId, freeze } = body;
      const updated = await prisma.asset.update({
        where: { id: assetId },
        data: { status: freeze ? AssetStatus.SUSPENDED : AssetStatus.ACTIVE }
      });
      return NextResponse.json({ success: true, message: `Asset ${updated.symbol} status set to ${updated.status}` });
    }

    if (action === 'ADD_ASSET') {
      const { type, symbol, name, logoUrl, currentPrice, outstandingShares, publicFloat, volatility } = body;
      const totalShares = parseFloat(outstandingShares || 10000000);
      const floatShares = parseFloat(publicFloat || 8000000);
      const price = parseFloat(currentPrice || 100.0);
      
      const newAsset = await prisma.$transaction(async (tx) => {
        const asset = await tx.asset.create({
          data: {
            type,
            symbol: symbol.toUpperCase(),
            name,
            logoUrl: logoUrl || '/logos/default.png',
            outstandingShares: totalShares,
            publicFloat: floatShares,
            lockedReserve: totalShares - floatShares
          }
        });

        await tx.assetStatistic.create({
          data: {
            assetId: asset.id,
            currentPrice: price,
            openPrice: price,
            highPrice: price,
            lowPrice: price,
            previousClose: price,
            volatility: parseFloat(volatility || 0.1),
            marketCap: totalShares * price
          }
        });

        return asset;
      });

      return NextResponse.json({ success: true, message: `Successfully added new asset: ${newAsset.symbol}`, asset: newAsset });
    }

    if (action === 'REMOVE_ASSET') {
      const { assetId } = body;
      await prisma.asset.delete({
        where: { id: assetId }
      });
      return NextResponse.json({ success: true, message: `Successfully deleted asset` });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Admin API error:', error);
    return NextResponse.json({ error: error.message || 'Server error running admin command' }, { status: 500 });
  }
}
