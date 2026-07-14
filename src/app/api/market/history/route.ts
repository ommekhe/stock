import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient, OHLCInterval, OrderMethod } from '@prisma/client';

const prisma = new PrismaClient();

const intervalMap: Record<string, OHLCInterval> = {
  '1m': OHLCInterval.M1,
  '5m': OHLCInterval.M5,
  '15m': OHLCInterval.M15,
  '30m': OHLCInterval.M30,
  '1h': OHLCInterval.H1,
  '4h': OHLCInterval.H4,
  '1d': OHLCInterval.D1,
  '1w': OHLCInterval.W1,
  '1M': OHLCInterval.MN
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const symbol = searchParams.get('symbol');
    const interval = searchParams.get('interval') || '1m';

    if (!symbol) {
      return NextResponse.json({ error: 'Asset symbol is required' }, { status: 400 });
    }

    const validIntervals = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w', '1M'];
    if (!validIntervals.includes(interval)) {
      return NextResponse.json({ error: 'Invalid interval timeframe specified' }, { status: 400 });
    }

    const asset = await prisma.asset.findUnique({
      where: { symbol: symbol.toUpperCase() },
      include: { statistics: true }
    });

    if (!asset || !asset.statistics) {
      return NextResponse.json({ error: 'Asset or asset statistics not found' }, { status: 404 });
    }

    const ohlcInterval = intervalMap[interval];

    // Fetch permanent candlesticks from AssetOHLC table
    const dbCandles = await prisma.assetOHLC.findMany({
      where: {
        assetId: asset.id,
        interval: ohlcInterval
      },
      orderBy: { timestamp: 'asc' }
    });

    const candlesticks = [];
    const volumeData = [];

    const toISTSeconds = (date: Date) => {
      const utcSeconds = Math.floor(date.getTime() / 1000);
      return utcSeconds + 19800; // shift to IST
    };

    const now = new Date();
    let blockIntervalMs = 60000;
    if (interval === '5m') blockIntervalMs = 5 * 60000;
    else if (interval === '15m') blockIntervalMs = 15 * 60000;
    else if (interval === '30m') blockIntervalMs = 30 * 60000;
    else if (interval === '1h') blockIntervalMs = 60 * 60000;
    else if (interval === '4h') blockIntervalMs = 4 * 60 * 60000;
    else if (interval === '1d') blockIntervalMs = 24 * 60 * 60000;
    else if (interval === '1w') blockIntervalMs = 7 * 24 * 60 * 60000;
    else if (interval === '1M') blockIntervalMs = 30 * 24 * 60 * 60000;

    const currentBlockStart = new Date(Math.floor(now.getTime() / blockIntervalMs) * blockIntervalMs);

    if (dbCandles.length > 0) {
      let lastTime = 0;
      for (const c of dbCandles) {
        let timeInSecs = toISTSeconds(new Date(c.timestamp));
        
        if (timeInSecs <= lastTime) {
          timeInSecs = lastTime + 1;
        }
        lastTime = timeInSecs;

        candlesticks.push({
          time: timeInSecs,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close
        });

        volumeData.push({
          time: timeInSecs,
          value: c.volume,
          color: c.close >= c.open ? '#00e67644' : '#ff3d0044'
        });
      }

      // Check if the last candle is for the current active block
      const lastDbCandle = dbCandles[dbCandles.length - 1];
      const lastDbCandleTime = new Date(lastDbCandle.timestamp);
      
      if (lastDbCandleTime.getTime() < currentBlockStart.getTime()) {
        // Append a live candle for the current active interval
        const liveOpen = lastDbCandle.close;
        const liveClose = asset.currentPrice;
        const liveHigh = Math.max(liveOpen, liveClose);
        const liveLow = Math.min(liveOpen, liveClose);
        const liveTime = toISTSeconds(currentBlockStart);

        candlesticks.push({
          time: liveTime,
          open: liveOpen,
          high: liveHigh,
          low: liveLow,
          close: liveClose
        });

        volumeData.push({
          time: liveTime,
          value: 0.0,
          color: liveClose >= liveOpen ? '#00e67644' : '#ff3d0044'
        });
      } else {
        // The last candle matches the current active block. Update it with live price ticks
        const lastCandleIndex = candlesticks.length - 1;
        const liveClose = asset.currentPrice;
        candlesticks[lastCandleIndex].close = liveClose;
        candlesticks[lastCandleIndex].high = Math.max(candlesticks[lastCandleIndex].high, liveClose);
        candlesticks[lastCandleIndex].low = Math.min(candlesticks[lastCandleIndex].low, liveClose);
      }
    } else {
      // Fallback starting candle representing the current active interval
      const startingTime = toISTSeconds(currentBlockStart);
      const openPrice = asset.statistics.openPrice;
      const closePrice = asset.currentPrice;
      
      candlesticks.push({
        time: startingTime,
        open: openPrice,
        high: Math.max(openPrice, closePrice),
        low: Math.min(openPrice, closePrice),
        close: closePrice
      });
      volumeData.push({
        time: startingTime,
        value: 0.0,
        color: closePrice >= openPrice ? '#00e67644' : '#ff3d0044'
      });
    }

    // Fetch related news articles
    const storyTags = await prisma.newsAssetTag.findMany({
      where: { assetId: asset.id },
      include: { news: true },
      orderBy: { news: { timestamp: 'desc' } },
      take: 5
    });
    const news = storyTags.map(st => st.news);

    // Fetch and aggregate bids (BUY orders)
    const bidsRaw = await prisma.order.findMany({
      where: {
        assetId: asset.id,
        type: 'BUY',
        status: { in: ['PENDING', 'PARTIALLY_FILLED'] },
        method: OrderMethod.LIMIT
      },
      orderBy: { price: 'desc' }
    });

    const bidsMap: Record<number, number> = {};
    for (const b of bidsRaw) {
      const p = b.price || 0;
      const q = b.quantity - b.filledQty;
      bidsMap[p] = (bidsMap[p] || 0) + q;
    }
    const bids = Object.keys(bidsMap)
      .map(p => ({ price: parseFloat(p), quantity: bidsMap[parseFloat(p)] }))
      .sort((a, b) => b.price - a.price)
      .slice(0, 5);

    // Fetch and aggregate asks (SELL orders)
    const asksRaw = await prisma.order.findMany({
      where: {
        assetId: asset.id,
        type: 'SELL',
        status: { in: ['PENDING', 'PARTIALLY_FILLED'] },
        method: OrderMethod.LIMIT
      },
      orderBy: { price: 'asc' }
    });

    const asksMap: Record<number, number> = {};
    for (const a of asksRaw) {
      const p = a.price || 0;
      const q = a.quantity - a.filledQty;
      asksMap[p] = (asksMap[p] || 0) + q;
    }
    const asks = Object.keys(asksMap)
      .map(p => ({ price: parseFloat(p), quantity: asksMap[parseFloat(p)] }))
      .sort((a, b) => a.price - b.price)
      .slice(0, 5);

    // Fetch last 30 trades for this asset to populate the trade tape
    const trades = await prisma.trade.findMany({
      where: { assetId: asset.id },
      orderBy: { timestamp: 'desc' },
      take: 30,
      include: {
        buyOrder: {
          select: {
            type: true
          }
        }
      }
    });

    const mappedTrades = trades.map((t: any) => ({
      id: t.id,
      assetId: t.assetId,
      price: t.price,
      quantity: t.quantity,
      timestamp: t.timestamp,
      type: t.buyOrder?.type || 'BUY'
    }));

    // Map stats columns for client rendering compatibility
    const mappedAsset = {
      ...asset,
      currentPrice: asset.currentPrice,
      dailyChange: asset.statistics.dailyChange,
      highPrice: asset.statistics.highPrice,
      lowPrice: asset.statistics.lowPrice,
      volatility: asset.statistics.volatility,
      volume24h: asset.statistics.volume24h,
      marketCap: asset.statistics.marketCap
    };

    return NextResponse.json({
      asset: mappedAsset,
      candlesticks,
      volume: volumeData,
      news,
      bids,
      asks,
      trades: mappedTrades,
      timezone: 'Asia/Kolkata'
    });
  } catch (error: any) {
    console.error('Fetch asset history error:', error);
    return NextResponse.json({ error: 'Server error retrieving asset history' }, { status: 500 });
  }
}
