import { PrismaClient, AssetOHLC, Trade, OHLCInterval } from '@prisma/client';

const prisma = new PrismaClient();

// Map string intervals to OHLCInterval enums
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

/**
 * Compiles the 1-minute candle for the completed minute block.
 * Anchors the candle to the start of the minute.
 */
export async function compileOneMinuteCandle(assetId: string, minuteStart: Date, minuteEnd: Date): Promise<AssetOHLC | null> {
  try {
    // Fetch trades that executed within this 1-minute window
    const trades = await prisma.trade.findMany({
      where: {
        assetId,
        timestamp: {
          gte: minuteStart,
          lt: minuteEnd
        }
      },
      orderBy: { timestamp: 'asc' }
    });

    let open = 0;
    let high = 0;
    let low = 0;
    let close = 0;
    let volume = 0;
    let tradeCount = trades.length;

    const asset = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) return null;

    if (tradeCount > 0) {
      open = trades[0].price;
      close = trades[trades.length - 1].price;
      high = Math.max(...trades.map(t => t.price));
      low = Math.min(...trades.map(t => t.price));
      volume = trades.reduce((sum, t) => sum + t.quantity, 0);
    } else {
      // Fetch previous M1 candle close price
      const prevCandle = await prisma.assetOHLC.findFirst({
        where: { assetId, interval: OHLCInterval.M1 },
        orderBy: { timestamp: 'desc' }
      });

      const openPrice = prevCandle ? prevCandle.close : asset.currentPrice;
      const closePrice = asset.currentPrice;
      open = openPrice;
      close = closePrice;
      high = Math.max(openPrice, closePrice);
      low = Math.min(openPrice, closePrice);
      volume = 0;
    }

    const candle = await prisma.assetOHLC.upsert({
      where: {
        assetId_interval_timestamp: {
          assetId,
          interval: OHLCInterval.M1,
          timestamp: minuteStart
        }
      },
      update: {
        open: parseFloat(open.toFixed(2)),
        high: parseFloat(high.toFixed(2)),
        low: parseFloat(low.toFixed(2)),
        close: parseFloat(close.toFixed(2)),
        volume: parseFloat(volume.toFixed(2)),
        tradeCount
      },
      create: {
        assetId,
        interval: OHLCInterval.M1,
        open: parseFloat(open.toFixed(2)),
        high: parseFloat(high.toFixed(2)),
        low: parseFloat(low.toFixed(2)),
        close: parseFloat(close.toFixed(2)),
        volume: parseFloat(volume.toFixed(2)),
        tradeCount,
        timestamp: minuteStart
      }
    });

    return candle;
  } catch (error) {
    console.error(`Error compiling 1m candle for asset ${assetId}:`, error);
    return null;
  }
}

/**
 * Aggregates a higher timeframe candle by compounding lower timeframe candles.
 */
export async function aggregateTimeframe(
  assetId: string,
  targetInterval: string,
  sourceInterval: string,
  blockStart: Date,
  blockEnd: Date
): Promise<AssetOHLC | null> {
  try {
    const targetEnum = intervalMap[targetInterval];
    const sourceEnum = intervalMap[sourceInterval];

    const sourceCandles = await prisma.assetOHLC.findMany({
      where: {
        assetId,
        interval: sourceEnum,
        timestamp: {
          gte: blockStart,
          lt: blockEnd
        }
      },
      orderBy: { timestamp: 'asc' }
    });

    const asset = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) return null;

    let open = 0;
    let high = 0;
    let low = 0;
    let close = 0;
    let volume = 0;
    let tradeCount = 0;

    if (sourceCandles.length > 0) {
      open = sourceCandles[0].open;
      close = sourceCandles[sourceCandles.length - 1].close;
      high = Math.max(...sourceCandles.map(c => c.high));
      low = Math.min(...sourceCandles.map(c => c.low));
      volume = sourceCandles.reduce((sum, c) => sum + c.volume, 0);
      tradeCount = sourceCandles.reduce((sum, c) => sum + c.tradeCount, 0);
    } else {
      const prevCandle = await prisma.assetOHLC.findFirst({
        where: { assetId, interval: targetEnum },
        orderBy: { timestamp: 'desc' }
      });
      const openPrice = prevCandle ? prevCandle.close : asset.currentPrice;
      const closePrice = asset.currentPrice;
      open = openPrice;
      close = closePrice;
      high = Math.max(openPrice, closePrice);
      low = Math.min(openPrice, closePrice);
    }

    const candle = await prisma.assetOHLC.upsert({
      where: {
        assetId_interval_timestamp: {
          assetId,
          interval: targetEnum,
          timestamp: blockStart
        }
      },
      update: {
        open: parseFloat(open.toFixed(2)),
        high: parseFloat(high.toFixed(2)),
        low: parseFloat(low.toFixed(2)),
        close: parseFloat(close.toFixed(2)),
        volume: parseFloat(volume.toFixed(2)),
        tradeCount
      },
      create: {
        assetId,
        interval: targetEnum,
        open: parseFloat(open.toFixed(2)),
        high: parseFloat(high.toFixed(2)),
        low: parseFloat(low.toFixed(2)),
        close: parseFloat(close.toFixed(2)),
        volume: parseFloat(volume.toFixed(2)),
        tradeCount,
        timestamp: blockStart
      }
    });

    return candle;
  } catch (error) {
    console.error(`Error aggregating timeframe ${targetInterval} for asset ${assetId}:`, error);
    return null;
  }
}

/**
 * Orchestrates multi-timeframe candle rollups for all completed intervals at the rollover moment.
 */
export async function processMarketRollups(now: Date) {
  try {
    const assets = await prisma.asset.findMany({ select: { id: true } });
    const currentMs = now.getTime();
    const minuteBlock = Math.floor(currentMs / 60000);
    
    const minuteEnd = new Date(minuteBlock * 60000);
    const minuteStart = new Date((minuteBlock - 1) * 60000);

    for (const asset of assets) {
      // Compile 1-minute candle
      await compileOneMinuteCandle(asset.id, minuteStart, minuteEnd);

      const min = now.getUTCMinutes();
      const hour = now.getUTCHours();

      const getStartOfBlock = (minutesAgo: number) => new Date(minuteEnd.getTime() - minutesAgo * 60000);

      // 5 Minutes
      if (min % 5 === 0) {
        await aggregateTimeframe(asset.id, '5m', '1m', getStartOfBlock(5), minuteEnd);
      }

      // 15 Minutes
      if (min % 15 === 0) {
        await aggregateTimeframe(asset.id, '15m', '5m', getStartOfBlock(15), minuteEnd);
      }

      // 30 Minutes
      if (min % 30 === 0) {
        await aggregateTimeframe(asset.id, '30m', '15m', getStartOfBlock(30), minuteEnd);
      }

      // 1 Hour
      if (min === 0) {
        await aggregateTimeframe(asset.id, '1h', '30m', getStartOfBlock(60), minuteEnd);
      }

      // 4 Hours
      if (min === 0 && hour % 4 === 0) {
        await aggregateTimeframe(asset.id, '4h', '1h', getStartOfBlock(240), minuteEnd);
      }

      // 1 Day
      if (min === 0 && hour === 18) {
        await aggregateTimeframe(asset.id, '1d', '4h', getStartOfBlock(1440), minuteEnd);
      }

      // 1 Week
      if (min === 0 && hour === 18 && now.getUTCDay() === 0) {
        await aggregateTimeframe(asset.id, '1w', '1d', getStartOfBlock(10080), minuteEnd);
      }

      // 1 Month
      const nextISTHour = new Date(minuteEnd.getTime() + 19800000);
      if (nextISTHour.getHours() === 0 && nextISTHour.getMinutes() === 0 && nextISTHour.getDate() === 1) {
        const prevMonthStart = new Date(nextISTHour);
        prevMonthStart.setMonth(prevMonthStart.getMonth() - 1);
        prevMonthStart.setDate(1);
        prevMonthStart.setHours(0, 0, 0, 0);

        const queryStartUTC = new Date(prevMonthStart.getTime() - 19800000);
        await aggregateTimeframe(asset.id, '1M', '1d', queryStartUTC, minuteEnd);
      }
    }
  } catch (error) {
    console.error('Error executing processMarketRollups:', error);
  }
}

/**
 * Calculates dynamic rolling 24-hour statistics for all assets.
 */
export async function compileRollingStatistics() {
  try {
    const assets = await prisma.asset.findMany();
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    for (const asset of assets) {
      const stats = await prisma.assetStatistic.findUnique({
        where: { assetId: asset.id }
      });
      if (!stats) continue;

      // Query price history in the last 24 hours for precise high/low bounds
      const priceHistory24h = await prisma.assetPriceHistory.findMany({
        where: {
          assetId: asset.id,
          timestamp: { gte: oneDayAgo }
        }
      });

      let high24h = asset.currentPrice;
      let low24h = asset.currentPrice;

      if (priceHistory24h.length > 0) {
        high24h = Math.max(...priceHistory24h.map(h => h.price), asset.currentPrice);
        low24h = Math.min(...priceHistory24h.map(h => h.price), asset.currentPrice);
      }

      // Query M1 candles for 24h volume aggregation
      const candles24h = await prisma.assetOHLC.findMany({
        where: {
          assetId: asset.id,
          interval: OHLCInterval.M1,
          timestamp: { gte: oneDayAgo }
        }
      });
      const volume24h = candles24h.reduce((sum, c) => sum + c.volume, 0);

      const firstCandle = await prisma.assetOHLC.findFirst({
        where: {
          assetId: asset.id,
          interval: OHLCInterval.M1,
          timestamp: { gte: oneDayAgo }
        },
        orderBy: { timestamp: 'asc' }
      });

      const startingPrice = firstCandle ? firstCandle.open : stats.openPrice;
      const priceChange24h = asset.currentPrice - startingPrice;
      const percentChange24h = startingPrice > 0 ? (priceChange24h / startingPrice) * 100 : 0;

      await prisma.assetStatistic.update({
        where: { assetId: asset.id },
        data: {
          highPrice: parseFloat(high24h.toFixed(2)),
          lowPrice: parseFloat(low24h.toFixed(2)),
          volume24h: parseFloat(volume24h.toFixed(2)),
          dailyChange: parseFloat(percentChange24h.toFixed(2))
        }
      });
    }
  } catch (error) {
    console.error('Error compiling rolling statistics:', error);
  }
}
