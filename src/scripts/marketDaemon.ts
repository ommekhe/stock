import { PrismaClient, Asset, Order, Trade, OrderType, OrderStatus } from '@prisma/client';
import { WebSocketServer, WebSocket } from 'ws';
import { matchAssetOrders } from '../lib/engine/OrderMatchingEngine';
import { calculateVolatility } from '../lib/engine/VolatilityEngine';
import { triggerRandomEvent } from '../lib/engine/MarketEventEngine';
import { processMarketRollups, compileRollingStatistics } from '../lib/engine/MarketDataEngine';
import { tickMarketIntelligenceEngine } from '../lib/engine/MarketIntelligenceEngine';
import { resolvePendingPredictions } from '../lib/marketEngine';
import { runSimulationCycle } from '../lib/engine/MarketSimulationEngine';
import { placeOrder, cancelOrder } from '../lib/orderEngine';
import { compileHourlyPortfolioSnapshots } from '../lib/portfolio';

const prisma = new PrismaClient();
const PORT = 3001;

// Keep track of connected WebSocket clients
const clients = new Set<WebSocket>();

// Keep track of the active minute block for candle generation
let currentMinuteBlock = Math.floor(Date.now() / 60000);

// Initialize WebSocket Server
const wss = new WebSocketServer({ port: PORT });
console.log(`🚀 VStock WebSocket Server initialized on port ${PORT}`);

wss.on('connection', (ws: WebSocket) => {
  clients.add(ws);
  console.log(`🔌 Client connected. Total active connections: ${clients.size}`);

  sendMarketSnapshot(ws);

  ws.on('message', async (message: string) => {
    try {
      const payload = JSON.parse(message);
      if (payload.type === 'TRIGGER_BROADCAST') {
        console.log('⚡ Received TRIGGER_BROADCAST trigger. Broadcasters fired!');
        await broadcastMarketUpdate();
      }
    } catch (e) {}
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`🔌 Client disconnected. Remaining: ${clients.size}`);
  });

  ws.on('error', (err) => {
    console.error('WebSocket client error:', err);
    clients.delete(ws);
  });
});

/**
 * Sends a full market data snapshot to a specific client.
 */
async function sendMarketSnapshot(ws: WebSocket) {
  try {
    const rawAssets = await prisma.asset.findMany({
      include: {
        statistics: true,
        sentiment: true
      },
      orderBy: { symbol: 'asc' }
    });

    const assets = rawAssets.map((asset: any) => ({
      ...asset,
      currentPrice: asset.statistics?.currentPrice ?? 10.0,
      dailyChange: asset.statistics?.dailyChange ?? 0.0,
      highPrice: asset.statistics?.highPrice ?? 10.0,
      lowPrice: asset.statistics?.lowPrice ?? 10.0,
      volatility: asset.statistics?.volatility ?? 0.1,
      volume24h: asset.statistics?.volume24h ?? 0.0
    }));

    const news = await prisma.newsStory.findMany({
      orderBy: { timestamp: 'desc' },
      take: 20
    });

    const recentTrades = await prisma.trade.findMany({
      orderBy: { timestamp: 'desc' },
      take: 50,
      include: {
        buyOrder: {
          include: {
            asset: { select: { symbol: true, name: true } }
          }
        }
      }
    });

    ws.send(JSON.stringify({
      type: 'SNAPSHOT',
      data: {
        assets,
        news,
        trades: recentTrades
      }
    }));
  } catch (error) {
    console.error('Error sending market snapshot:', error);
  }
}

/**
 * Broadcasts market updates to all connected clients.
 */
async function broadcastUpdate(payload: any) {
  const message = JSON.stringify(payload);
  Array.from(clients).forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

/**
 * Orchestrator loop representing a single 5-second Market Engine cycle.
 */
async function runEngineCycle() {
  try {
    // 1. Read global state configuration (survives restart, database-backed)
    let config = await prisma.marketConfig.findFirst();
    if (!config) {
      config = await prisma.marketConfig.create({
        data: { name: 'System Configuration', botsActive: true, mmActive: true }
      });
    }

    if (config.isPaused) {
      console.log('⏸️ Market Engine is PAUSED by administration.');
      return;
    }

    const now = new Date();
    const minuteBlock = Math.floor(now.getTime() / 60000);

    const mmUser = await prisma.user.findFirst({
      where: { email: 'marketmaker@vstock.com' }
    });
    const mmUserId = mmUser ? mmUser.id : 'market-maker-id';

    // 2. Fetch all active assets
    const assets = await prisma.asset.findMany({
      include: {
        statistics: true,
        sentiment: true
      }
    });

    // 3. Resolve expired predictions automatically
    await resolvePendingPredictions();

    // Run Bot Simulation Tick Cycle
    await runSimulationCycle(now);

    // Run dynamic Market Maker AI provider
    await executeMarketMakerAI(assets, config);

    // Run Market Intelligence Engine lifecycle ticks
    await tickMarketIntelligenceEngine(now);

    // 4. Generate random global event (20% probability per cycle)
    if (Math.random() < 0.20 && assets.length > 0) {
      const targetAsset = assets[Math.floor(Math.random() * assets.length)];
      await triggerRandomEvent(targetAsset);
    }

    const priceChanges: Record<string, number> = {};

    for (const asset of assets) {
      // A. Run Order Matching Price-Time Sweep
      await matchAssetOrders(asset.id);

      // B. Fetch updated asset details (to pick up changes made by matchAssetOrders/calculateNewPrice)
      const freshAsset = await prisma.asset.findUnique({
        where: { id: asset.id },
        include: { statistics: true }
      });
      const activePrice = freshAsset ? freshAsset.currentPrice : asset.currentPrice;

      // C. Fetch updated order books
      const pendingBids = await prisma.order.findMany({
        where: { assetId: asset.id, type: 'BUY', status: { in: ['PENDING', 'PARTIALLY_FILLED'] } }
      });

      const pendingAsks = await prisma.order.findMany({
        where: { assetId: asset.id, type: 'SELL', status: { in: ['PENDING', 'PARTIALLY_FILLED'] } }
      });

      // D. Log dynamic bid/ask bounds to MarketSnapshot
      const bestBidPrice = pendingBids[0]?.price || activePrice * 0.99;
      const bestAskPrice = pendingAsks[0]?.price || activePrice * 1.01;
      const bidDepth = pendingBids.reduce((sum, o) => sum + (o.quantity - o.filledQty), 0);
      const askDepth = pendingAsks.reduce((sum, o) => sum + (o.quantity - o.filledQty), 0);

      await prisma.marketSnapshot.create({
        data: {
          assetId: asset.id,
          bidPrice: bestBidPrice,
          askPrice: bestAskPrice,
          lastTradePrice: activePrice,
          bidDepth,
          askDepth
        }
      });

      priceChanges[asset.symbol] = activePrice;
    }

    // 5. Check if the minute rolled over to generate candlestick charts
    if (minuteBlock > currentMinuteBlock) {
      console.log(`🕒 Minute rolled over from ${currentMinuteBlock} to ${minuteBlock}. Aggregating candles & stats...`);
      await processMarketRollups(now);
      await compileRollingStatistics();

      // Hourly check for portfolio snapshots
      const currentHour = new Date(currentMinuteBlock * 60000).getUTCHours();
      const newHour = new Date(minuteBlock * 60000).getUTCHours();
      if (currentHour !== newHour) {
        await compileHourlyPortfolioSnapshots();
      }

      currentMinuteBlock = minuteBlock;
    }

    // 6. Broadcast updates to WebSocket clients
    await broadcastMarketUpdate();

    console.log(`✓ Market Engine cycle complete. Broadcaster active. Prices:`, priceChanges);
  } catch (error) {
    console.error('❌ Error executing Market Engine cycle:', error);
  }
}

/**
 * Broadcasts market updates to all connected clients.
 */
async function broadcastMarketUpdate() {
  try {
    const rawAssets = await prisma.asset.findMany({
      include: { statistics: true, sentiment: true },
      orderBy: { symbol: 'asc' }
    });

    const updatedAssets = rawAssets.map((asset: any) => ({
      ...asset,
      currentPrice: asset.statistics?.currentPrice ?? 10.0,
      dailyChange: asset.statistics?.dailyChange ?? 0.0,
      highPrice: asset.statistics?.highPrice ?? 10.0,
      lowPrice: asset.statistics?.lowPrice ?? 10.0,
      volatility: asset.statistics?.volatility ?? 0.1,
      volume24h: asset.statistics?.volume24h ?? 0.0
    }));

    const updatedNews = await prisma.newsStory.findMany({ orderBy: { timestamp: 'desc' }, take: 10 });
    const updatedTrades = await prisma.trade.findMany({
      orderBy: { timestamp: 'desc' },
      take: 20,
      include: {
        buyOrder: {
          include: {
            asset: { select: { symbol: true } }
          }
        }
      }
    });

    broadcastUpdate({
      type: 'UPDATE',
      data: {
        assets: updatedAssets,
        news: updatedNews,
        trades: updatedTrades
      }
    });
  } catch (error) {
    console.error('Error in broadcastMarketUpdate:', error);
  }
}

/**
 * Rebuilt Market Maker AI: invisible participant providing liquidity and balance
 */
async function executeMarketMakerAI(assets: any[], config: any) {
  if (!config.mmActive) return;

  const mmUser = await prisma.user.findFirst({
    where: { email: 'marketmaker@vstock.com' }
  });
  if (!mmUser) return;
  const mmUserId = mmUser.id;

  for (const asset of assets) {
    try {
      // 0. Cancel old MM orders to provide fresh tight quotes
      const mmOrders = await prisma.order.findMany({
        where: {
          userId: mmUserId,
          assetId: asset.id,
          status: { in: ['PENDING', 'PARTIALLY_FILLED'] }
        }
      });
      for (const order of mmOrders) {
        try {
          await cancelOrder(order.id, mmUserId);
        } catch (err) {}
      }

      // Fetch MM inventory
      const mmHolding = await prisma.holding.findFirst({
        where: { userId: mmUserId, assetId: asset.id }
      });
      const mmInventory = mmHolding ? mmHolding.quantity : 0;
      const totalShares = asset.outstandingShares;
      const inventoryRatio = totalShares > 0 ? mmInventory / totalShares : 1.0;

      // Query active pending orders for this asset (non-MM)
      const nonMmBids = await prisma.order.findMany({
        where: {
          assetId: asset.id,
          type: 'BUY',
          status: 'PENDING',
          userId: { not: mmUserId }
        },
        orderBy: { price: 'desc' }
      });

      const nonMmAsks = await prisma.order.findMany({
        where: {
          assetId: asset.id,
          type: 'SELL',
          status: 'PENDING',
          userId: { not: mmUserId }
        },
        orderBy: { price: 'asc' }
      });

      // Calculate recent volatility
      const recentTicks = await prisma.assetPriceHistory.findMany({
        where: { assetId: asset.id },
        orderBy: { timestamp: 'desc' },
        take: 10
      });
      let volatility = 0.002;
      if (recentTicks.length >= 2) {
        const prices = recentTicks.map(t => t.price);
        const mean = prices.reduce((sum, p) => sum + p, 0) / prices.length;
        const variance = prices.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / (prices.length - 1);
        volatility = Math.sqrt(variance) / mean;
      }

      // Determine recent momentum trend
      let sentiment = 'NEUTRAL';
      let momentumAdjustment = 0;
      if (recentTicks.length >= 5) {
        const earliest = recentTicks[recentTicks.length - 1].price;
        const latest = recentTicks[0].price;
        const changeRatio = (latest - earliest) / earliest;
        if (changeRatio > 0.005) {
          sentiment = 'BULLISH';
          momentumAdjustment = 0.001;
        } else if (changeRatio < -0.005) {
          sentiment = 'BEARISH';
          momentumAdjustment = -0.001;
        }
      }

      // Determine order book pressure (non-MM orders)
      const buyDemand = nonMmBids.reduce((sum, o) => sum + (o.quantity - o.filledQty), 0);
      const sellSupply = nonMmAsks.reduce((sum, o) => sum + (o.quantity - o.filledQty), 0);
      let pressureAdjustment = 0;
      if (buyDemand > 0 || sellSupply > 0) {
        const imbalance = (buyDemand - sellSupply) / (buyDemand + sellSupply || 1);
        pressureAdjustment = imbalance * 0.003;
      }

      // Inventory Balancing Skew
      let inventorySkew = 0;
      if (inventoryRatio < 0.4) {
        inventorySkew = (0.4 - inventoryRatio) * 0.08;
      } else if (inventoryRatio > 0.6) {
        inventorySkew = (0.6 - inventoryRatio) * 0.08;
      }

      // Volatility-based Mode determination
      let mode = 'NEUTRAL';
      if (volatility > 0.015) {
        mode = 'RISK_OFF';
      } else if (volatility > 0.008) {
        mode = 'DEFENSIVE';
      } else if (volatility < 0.002) {
        mode = 'AGGRESSIVE';
      } else {
        mode = 'RISK_ON';
      }

      // Calculate dynamic spread
      let spread = 0.005;
      if (volatility > 0.015) {
        spread = 0.02;
      } else if (volatility > 0.008) {
        spread = 0.01;
      } else if (volatility < 0.002) {
        spread = 0.002;
      } else {
        spread = 0.005;
      }

      // Target pricing calculations
      const currentPrice = asset.currentPrice;
      const targetPrice = currentPrice * (1 + momentumAdjustment + pressureAdjustment + inventorySkew);

      // Measure real users participation for future scaling
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const recentTrades = await prisma.trade.findMany({
        where: {
          assetId: asset.id,
          timestamp: { gte: oneHourAgo }
        },
        include: {
          buyOrder: { include: { user: true } },
          sellOrder: { include: { user: true } }
        }
      });

      let realUserTradesCount = 0;
      let totalTradesCount = recentTrades.length;
      for (const t of recentTrades) {
        const isBuyBot = t.buyOrder.user.email.endsWith('@vstock.bot') || t.buyOrder.user.email === 'marketmaker@vstock.com';
        const isSellBot = t.sellOrder.user.email.endsWith('@vstock.bot') || t.sellOrder.user.email === 'marketmaker@vstock.com';
        if (!isBuyBot || !isSellBot) {
          realUserTradesCount++;
        }
      }

      let mmScaleFactor = 1.0;
      if (totalTradesCount > 10) {
        const realRatio = realUserTradesCount / totalTradesCount;
        mmScaleFactor = Math.max(0.1, 1.0 - (realRatio * 1.5));
      }

      // Quantity Calculations based on Volatility Mode
      let baseQty = Math.max(10, Math.floor(2000 / currentPrice));
      if (mode === 'RISK_OFF' || mode === 'DEFENSIVE') {
        baseQty = Math.max(5, Math.floor(baseQty * 0.5));
      } else if (mode === 'AGGRESSIVE' || mode === 'RISK_ON') {
        baseQty = Math.floor(baseQty * 1.5);
      }
      baseQty = Math.max(2, Math.floor(baseQty * mmScaleFactor));

      // Define 4 pricing levels for bid/ask quotes
      const bidPrices = [
        parseFloat((targetPrice * (1 - spread / 2)).toFixed(2)),
        parseFloat((targetPrice * (1 - spread / 2 - 0.005)).toFixed(2)),
        parseFloat((targetPrice * (1 - spread / 2 - 0.012)).toFixed(2)),
        parseFloat((targetPrice * (1 - spread / 2 - 0.025)).toFixed(2))
      ];

      const askPrices = [
        parseFloat((targetPrice * (1 + spread / 2)).toFixed(2)),
        parseFloat((targetPrice * (1 + spread / 2 + 0.005)).toFixed(2)),
        parseFloat((targetPrice * (1 + spread / 2 + 0.012)).toFixed(2)),
        parseFloat((targetPrice * (1 + spread / 2 + 0.025)).toFixed(2))
      ];

      const levelQtys = [
        Math.max(1, Math.floor(baseQty * 0.8)),
        Math.max(1, Math.floor(baseQty * 1.2)),
        Math.max(1, Math.floor(baseQty * 1.8)),
        Math.max(1, Math.floor(baseQty * 2.5))
      ];

      // Place Buy Orders (Bids)
      for (let i = 0; i < bidPrices.length; i++) {
        const price = bidPrices[i];
        const qty = levelQtys[i];
        if (price > 0 && qty > 0) {
          const order = await placeOrder(mmUserId, asset.id, 'BUY', 'LIMIT', qty, price);
          await prisma.marketMakerOrder.create({
            data: {
              orderId: order.id,
              assetId: asset.id,
              type: OrderType.BUY,
              price,
              quantity: qty,
              status: OrderStatus.PENDING
            }
          });
        }
      }

      // Place Sell Orders (Asks)
      let remainingInventory = mmInventory;
      for (let i = 0; i < askPrices.length; i++) {
        const price = askPrices[i];
        const qty = levelQtys[i];
        if (price > 0 && qty > 0 && remainingInventory >= qty) {
          const order = await placeOrder(mmUserId, asset.id, 'SELL', 'LIMIT', qty, price);
          await prisma.marketMakerOrder.create({
            data: {
              orderId: order.id,
              assetId: asset.id,
              type: OrderType.SELL,
              price,
              quantity: qty,
              status: OrderStatus.PENDING
            }
          });
          remainingInventory -= qty;
        }
      }

      // Run match cycle immediately for the asset
      await matchAssetOrders(asset.id);

      // Log Quote structure in database
      await prisma.marketMakerQuote.create({
        data: {
          assetId: asset.id,
          bidPrices,
          askPrices,
          spread
        }
      });

      // Log State parameters in database
      await prisma.marketMakerState.create({
        data: {
          assetId: asset.id,
          sentiment,
          mode,
          volatility,
          inventoryRatio
        }
      });

      // Log diagnostic messages in database
      await prisma.marketMakerLog.create({
        data: {
          assetId: asset.id,
          message: `MM cycle executed. Sentiment: ${sentiment}, Mode: ${mode}, TargetPrice: ${targetPrice.toFixed(2)}, Spread: ${(spread*100).toFixed(2)}%, InvRatio: ${(inventoryRatio*100).toFixed(1)}%`
        }
      });

    } catch (err: any) {
      console.error(`❌ Market Maker Error for asset ${asset.symbol}:`, err.message || err);
      await prisma.marketMakerLog.create({
        data: {
          assetId: asset.id,
          message: `Error in MM execution: ${err.message || err}`
        }
      }).catch(() => {});
    }
  }
}

// Start continuous execution loop every 5 seconds
console.log('⚡ Market Engine daemon successfully booted. Loop started.');
setInterval(runEngineCycle, 5000);
