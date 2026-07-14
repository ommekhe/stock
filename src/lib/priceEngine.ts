import { PrismaClient, OrderType, VolatilityProfileName, LiquidityProfileName, OHLCInterval } from '@prisma/client';
import WebSocket from 'ws';

const prisma = new PrismaClient();

export interface EngineImpacts {
  demand: number;
  supply: number;
  popularity: number;
  event: number;
  marketMaker: number;
  momentum: number;
  volatility: number;
  liquidity: number;
}

/**
 * Main entrance of the modular Price Engine.
 * Calculates the final price of an asset after a matched trade completes,
 * logs the calculations, and broadcasts updates via WebSockets.
 */
export async function calculateNewPrice(
  assetId: string,
  tradeQty: number,
  matchPrice: number,
  tx: any // transaction context (prisma tx)
): Promise<number> {
  const asset = await tx.asset.findUnique({
    where: { id: assetId },
    include: {
      statistics: true,
      volatilityProfile: true,
      liquidityProfile: true,
      popularity: true
    }
  });

  if (!asset) {
    throw new Error(`Asset not found: ${assetId}`);
  }

  const oldPrice = asset.currentPrice;

  // 1. Fetch active engines configurations
  const enabledEngines = await tx.marketEngine.findMany();
  const engineMap = new Map(enabledEngines.map((e: any) => [e.name, e]));

  const getWeight = (name: string) => {
    const eng = engineMap.get(name) as any;
    return eng && eng.isEnabled ? eng.weight : 0.0;
  };

  // 2. Fetch required engine inputs
  const now = new Date();
  const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);

  // Fetch recent trades for rolling volume (last 10m)
  const recentTrades = await tx.trade.findMany({
    where: { assetId, timestamp: { gte: tenMinutesAgo } }
  });

  const totalBuyVol = recentTrades
    .filter((t: any) => t.buyOrder?.type === OrderType.BUY)
    .reduce((sum: number, t: any) => sum + t.quantity, 0);

  const totalSellVol = recentTrades
    .filter((t: any) => t.sellOrder?.type === OrderType.SELL)
    .reduce((sum: number, t: any) => sum + t.quantity, 0);

  const uniqueBuyers = new Set(recentTrades.map((t: any) => t.buyerId)).size;

  // Watchlist count
  const watchlistAdds = await tx.assetWatch.count({ where: { assetId } });

  // Order book depths
  const orderBookBids = await tx.order.findMany({
    where: { assetId, type: 'BUY', status: { in: ['PENDING', 'PARTIALLY_FILLED'] } }
  });
  const orderBookAsks = await tx.order.findMany({
    where: { assetId, type: 'SELL', status: { in: ['PENDING', 'PARTIALLY_FILLED'] } }
  });

  const bidDepth = orderBookBids.reduce((sum: number, o: any) => sum + (o.quantity - o.filledQty), 0);
  const askDepth = orderBookAsks.reduce((sum: number, o: any) => sum + (o.quantity - o.filledQty), 0);

  // 3. Execute individual engines
  // ENGINE 1: DEMAND ENGINE
  let demandImpact = 0;
  if (getWeight('DEMAND') > 0) {
    const tradeRatio = tradeQty / asset.publicFloat;
    const rollingRatio = totalBuyVol / asset.publicFloat;
    const searchCount = asset.popularity?.searchCount || 0;
    demandImpact = (tradeRatio * 0.1) + (rollingRatio * 0.15) + (uniqueBuyers * 0.002) + (watchlistAdds * 0.0001) + (searchCount * 0.00005);
    demandImpact *= getWeight('DEMAND');
  }

  // ENGINE 2: SUPPLY ENGINE
  let supplyImpact = 0;
  if (getWeight('SUPPLY') > 0) {
    const tradeRatio = tradeQty / asset.publicFloat;
    const rollingRatio = totalSellVol / asset.publicFloat;
    supplyImpact = -((tradeRatio * 0.1) + (rollingRatio * 0.15) + (askDepth / asset.publicFloat) * 0.05);
    supplyImpact *= getWeight('SUPPLY');
  }

  // ENGINE 3: POPULARITY ENGINE
  let popularityImpact = 0;
  if (getWeight('POPULARITY') > 0) {
    const score = asset.popularity?.score || 0;
    popularityImpact = (watchlistAdds * 0.0005) + (score * 0.01);
    popularityImpact *= getWeight('POPULARITY');
  }

  // ENGINE 4: EVENT ENGINE
  let eventImpact = 0;
  if (getWeight('EVENT') > 0) {
    const activeEvents = await tx.marketEvent.findMany({
      where: { status: 'ACTIVE', OR: [{ assetId }, { assetId: null }] },
      include: { impacts: true }
    });
    for (const ev of activeEvents) {
      for (const imp of ev.impacts) {
        eventImpact += (imp.demandImpact - imp.supplyImpact) * imp.currentValueScale * 0.02;
      }
    }
    eventImpact *= getWeight('EVENT');
  }

  // ENGINE 5: MARKET MAKER ENGINE
  let marketMakerImpact = 0;
  if (getWeight('MARKET_MAKER') > 0) {
    // Stabilize relative to stats baseline
    const stats = asset.statistics;
    if (stats && stats.openPrice > 0) {
      const deviation = (oldPrice - stats.openPrice) / stats.openPrice;
      marketMakerImpact = -deviation * 0.15; // mean reversion counterforce
    }
    marketMakerImpact *= getWeight('MARKET_MAKER');
  }

  // ENGINE 6: MOMENTUM ENGINE
  let momentumImpact = 0;
  if (getWeight('MOMENTUM') > 0) {
    // Look at last 5 M1 candles
    const recentCandles = await tx.assetOHLC.findMany({
      where: { assetId, interval: OHLCInterval.M1 },
      orderBy: { timestamp: 'desc' },
      take: 5
    });
    if (recentCandles.length > 0) {
      let closeSum = 0;
      let openSum = 0;
      for (const c of recentCandles) {
        closeSum += c.close;
        openSum += c.open;
      }
      const trend = openSum > 0 ? (closeSum - openSum) / openSum : 0;
      momentumImpact = trend * 0.25; // trend multiplier
    }
    momentumImpact *= getWeight('MOMENTUM');
  }

  // Calculate sum of base engines to feed into Volatility and Liquidity Engines
  const baseScore = demandImpact + supplyImpact + popularityImpact + eventImpact + marketMakerImpact + momentumImpact;

  // ENGINE 7: VOLATILITY ENGINE
  let volatilityImpact = 0;
  if (getWeight('VOLATILITY') > 0) {
    const indexValue = asset.volatilityProfile?.indexValue ?? 0.03;
    volatilityImpact = Math.sign(baseScore) * indexValue;
    volatilityImpact *= getWeight('VOLATILITY');
  }

  // ENGINE 8: LIQUIDITY ENGINE
  let liquidityImpact = 0;
  if (getWeight('LIQUIDITY') > 0) {
    const multiplier = asset.liquidityProfile?.multiplier ?? 1.0;
    const combinedBeforeLiquidity = baseScore + volatilityImpact;
    liquidityImpact = combinedBeforeLiquidity * (multiplier - 1.0);
    liquidityImpact *= getWeight('LIQUIDITY');
  }

  // 4. Combine all impact scores
  const combinedScore = baseScore + volatilityImpact + liquidityImpact;

  // 5. Compute deterministic final price
  let newPrice = oldPrice * (1 + combinedScore);

  // Lower bound stabilizer
  if (newPrice < 2.0) {
    newPrice = 2.0;
  }

  // Round to 2 decimal places
  newPrice = parseFloat(newPrice.toFixed(2));

  // 6. Update database models
  // A. Asset Price
  await tx.asset.update({
    where: { id: assetId },
    data: { currentPrice: newPrice }
  });

  // B. AssetPrice table
  await tx.assetPrice.upsert({
    where: { assetId },
    update: { price: newPrice },
    create: { assetId, price: newPrice }
  });

  // C. Asset Statistics
  const stats = asset.statistics;
  if (stats) {
    const newMarketCap = newPrice * asset.outstandingShares;
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const startingCandle = await tx.assetOHLC.findFirst({
      where: { assetId, interval: OHLCInterval.M1, timestamp: { gte: oneDayAgo } },
      orderBy: { timestamp: 'asc' }
    });
    const startingPrice = startingCandle ? startingCandle.open : stats.openPrice;
    const dailyChange = startingPrice > 0 ? ((newPrice - startingPrice) / startingPrice) * 100 : 0.0;

    let newHigh = stats.highPrice;
    let newLow = stats.lowPrice;
    if (newPrice > newHigh) newHigh = newPrice;
    if (newPrice < newLow) newLow = newPrice;

    await tx.assetStatistic.update({
      where: { assetId },
      data: {
        currentPrice: newPrice,
        highPrice: newHigh,
        lowPrice: newLow,
        marketCap: newMarketCap,
        volume24h: stats.volume24h + tradeQty,
        dailyChange: parseFloat(dailyChange.toFixed(2))
      }
    });
  }

  // D. OHLC Candlestick
  const candleTime = new Date();
  candleTime.setSeconds(0, 0);
  candleTime.setMilliseconds(0);

  const existingCandle = await tx.assetOHLC.findUnique({
    where: {
      assetId_interval_timestamp: {
        assetId,
        interval: OHLCInterval.M1,
        timestamp: candleTime
      }
    }
  });

  if (existingCandle) {
    await tx.assetOHLC.update({
      where: { id: existingCandle.id },
      data: {
        high: Math.max(existingCandle.high, newPrice),
        low: Math.min(existingCandle.low, newPrice),
        close: newPrice,
        volume: existingCandle.volume + tradeQty,
        tradeCount: existingCandle.tradeCount + 1
      }
    });
  } else {
    const prevCandle = await tx.assetOHLC.findFirst({
      where: { assetId, interval: OHLCInterval.M1 },
      orderBy: { timestamp: 'desc' }
    });
    const openPrice = prevCandle ? prevCandle.close : (stats ? stats.openPrice : newPrice);

    await tx.assetOHLC.create({
      data: {
        assetId,
        interval: OHLCInterval.M1,
        open: openPrice,
        high: newPrice,
        low: newPrice,
        close: newPrice,
        volume: tradeQty,
        tradeCount: 1,
        timestamp: candleTime
      }
    });
  }

  // E. AssetPriceHistory
  const priceHistory = await tx.assetPriceHistory.create({
    data: {
      assetId,
      price: newPrice,
      volume: tradeQty
    }
  });

  // F. MarketImpactLog
  await tx.marketImpactLog.create({
    data: {
      tradeId: priceHistory.id, // linked to the history entry ID
      assetId,
      demand: parseFloat(demandImpact.toFixed(6)),
      supply: parseFloat(supplyImpact.toFixed(6)),
      popularity: parseFloat(popularityImpact.toFixed(6)),
      event: parseFloat(eventImpact.toFixed(6)),
      marketMaker: parseFloat(marketMakerImpact.toFixed(6)),
      momentum: parseFloat(momentumImpact.toFixed(6)),
      volatility: parseFloat(volatilityImpact.toFixed(6)),
      liquidity: parseFloat(liquidityImpact.toFixed(6)),
      combinedScore: parseFloat(combinedScore.toFixed(6)),
      oldPrice,
      newPrice
    }
  });

  // 7. Trigger instant WebSocket broadcast notification
  triggerBroadcast();

  return newPrice;
}

/**
 * Triggers an immediate WebSocket broadcast from the background daemon
 */
export function triggerBroadcast() {
  const ws = new WebSocket('ws://localhost:3001');
  ws.on('open', () => {
    ws.send(JSON.stringify({ type: 'TRIGGER_BROADCAST' }));
    ws.close();
  });
  ws.on('error', () => {
    // Suppress connection failure errors in environments where server is offline
  });
}
