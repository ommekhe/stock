import { PrismaClient, OrderType, OrderMethod } from '@prisma/client';
import { placeOrder, matchOrderBook, cancelOrder } from '../orderEngine';

const prisma = new PrismaClient();

/**
 * Executes a single tick of the bot simulator.
 */
export async function runSimulationCycle(now: Date) {
  try {
    const config = await prisma.marketConfig.findFirst();
    if (!config || config.isPaused || !config.botsActive) {
      return;
    }

    const aggressiveness = config.botAggressiveness;

    // Fetch active bot users with profiles and wallets
    const bots = await prisma.user.findMany({
      where: { botProfile: { isNot: null }, status: 'ACTIVE' },
      include: {
        holdings: true,
        wallet: true,
        botProfile: true
      }
    });

    const assets = await prisma.asset.findMany({
      where: { status: 'ACTIVE' },
      include: {
        statistics: true
      }
    });

    const activeEvents = await prisma.marketEvent.findMany({
      where: { status: 'ACTIVE' }
    });

    // Count real users to scale down bot influence dynamically
    const realUserCount = await prisma.user.count({
      where: { botProfile: null, role: 'USER' }
    });

    for (const bot of bots) {
      try {
        if (!bot.botProfile) continue;

        const lastActive = bot.botProfile.updatedAt ? new Date(bot.botProfile.updatedAt) : null;
        const reactionSpeed = bot.botProfile.reactionSpeed || 120;
        
        // Scale reaction interval based on admin aggressiveness setting
        const aggressivenessScale = 1.3 - aggressiveness;
        const nextActiveTime = lastActive 
          ? lastActive.getTime() + (reactionSpeed * aggressivenessScale * 1000)
          : 0;

        if (now.getTime() < nextActiveTime) {
          continue; // Not ready to react yet
        }

        // Update bot active timestamp via BotProfile update (triggers updatedAt)
        await prisma.botProfile.update({
          where: { id: bot.botProfile.id },
          data: {}
        });

        // 1. Cancel stale pending orders of this bot (stagnant for >5 minutes)
        const pendingOrders = await prisma.order.findMany({
          where: { userId: bot.id, status: 'PENDING' }
        });
        const fiveMinutesAgo = now.getTime() - 5 * 60 * 1000;
        for (const order of pendingOrders) {
          if (new Date(order.timestamp).getTime() < fiveMinutesAgo) {
            try {
              await cancelOrder(order.id, bot.id);
            } catch (ce) {}
          }
        }

        // 2. Personalities Decision Loop
        await runBotPersonalityTactic(bot, assets, activeEvents, aggressivenessScale, realUserCount);

      } catch (botErr) {
        console.error(`Error in bot simulation iteration for bot ${bot.email}:`, botErr);
      }
    }
  } catch (err) {
    console.error('Error running simulation cycle:', err);
  }
}

/**
 * Processes logic for a single bot user based on their trading personality.
 */
async function runBotPersonalityTactic(bot: any, assets: any[], events: any[], speedScale: number, realUserCount: number) {
  if (!bot.wallet || !bot.botProfile) return;

  const cash = bot.wallet.balance;
  const style = bot.botProfile.style || 'CONSERVATIVE';
  const risk = bot.botProfile.riskScore || 0.3;

  // Dynamically scale down bot actions as real user participation grows
  const realUserScale = Math.max(0.01, 1.0 - (realUserCount / 100.0));
  const actionChance = risk * (1.2 / speedScale) * realUserScale;
  if (Math.random() > actionChance) {
    return; // Hold / Wait
  }

  // Pick a random asset to evaluate
  const asset = assets[Math.floor(Math.random() * assets.length)];
  const currentPrice = asset.statistics?.currentPrice || 10.0;
  const openingPrice = asset.statistics?.openPrice || currentPrice;
  const momentum = (currentPrice - openingPrice) / openingPrice;
  const dailyChange = asset.statistics?.dailyChange || 0;

  // Check if bot already holds this asset
  const holding = bot.holdings.find((h: any) => h.assetId === asset.id);
  const holdingQty = holding ? holding.quantity : 0;
  const avgBuyPrice = holding ? holding.averagePrice : 0;

  // Get active sentiment score
  const sentiment = await prisma.assetSentiment.findFirst({
    where: { assetId: asset.id }
  });
  const isBullish = sentiment ? sentiment.bullishScore > 0.5 : Math.random() > 0.4;

  // Check active events affecting the selected asset
  const assetEvents = events.filter(e => e.assetId === asset.id || e.assetId === null);
  const hasEvent = assetEvents.length > 0;
  const isPositiveEvent = hasEvent && assetEvents.some(e => 
    ['GAME_UPDATE', 'PATCH_NOTES', 'TOURNAMENT', 'ESPORTS_VICTORY', 'SEASON_LAUNCH', 'PLAYER_COUNT_INCREASE', 'NEW_DLC', 'COLLABORATION', 'ANNIVERSARY_EVENT', 'MOVIE_RELEASE'].includes(e.category)
  );
  const isNegativeEvent = hasEvent && assetEvents.some(e => 
    ['PLAYER_COUNT_DECREASE', 'MAJOR_BUG', 'SERVER_OUTAGE', 'NEGATIVE_COMMUNITY_REACTION', 'GAME_DELAY', 'GAME_SHUTDOWN_RUMOUR'].includes(e.category)
  );

  let finalAction: 'BUY' | 'SELL' | null = null;
  let orderMethod: 'LIMIT' | 'MARKET' = 'LIMIT';
  let targetPrice = currentPrice;
  let targetQty = 0;

  switch (style) {
    case 'CONSERVATIVE':
      if (holdingQty > 0) {
        if (currentPrice >= avgBuyPrice * 1.30 || currentPrice <= avgBuyPrice * 0.85) {
          finalAction = 'SELL';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 0.99;
          targetQty = holdingQty;
        }
      } else {
        if (isBullish && (asset.statistics?.volatility || 0.1) < 0.4 && cash > 1000) {
          finalAction = 'BUY';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 0.98;
          const spend = cash * 0.10;
          targetQty = Math.floor(spend / targetPrice);
        }
      }
      break;

    case 'SWING':
      if (holdingQty > 0) {
        if (momentum < -0.03) {
          finalAction = 'SELL';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 0.995;
          targetQty = holdingQty;
        }
      } else {
        if (momentum > 0.03 && cash > 800) {
          finalAction = 'BUY';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 1.002;
          const spend = cash * 0.15;
          targetQty = Math.floor(spend / targetPrice);
        }
      }
      break;

    case 'DAY_TRADER':
      if (holdingQty > 0) {
        if (currentPrice >= avgBuyPrice * 1.03 || currentPrice <= avgBuyPrice * 0.97) {
          finalAction = 'SELL';
          orderMethod = 'MARKET';
          targetQty = holdingQty;
        }
      } else {
        if (momentum > 0.01 && cash > 500) {
          finalAction = 'BUY';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 1.001;
          const spend = cash * 0.20;
          targetQty = Math.floor(spend / targetPrice);
        }
      }
      break;

    case 'SCALPER':
      if (holdingQty > 0 && Math.random() > 0.4) {
        finalAction = 'SELL';
        orderMethod = 'LIMIT';
        targetPrice = currentPrice * (1.005 + Math.random() * 0.005);
        targetQty = Math.min(holdingQty, 1 + Math.floor(Math.random() * 4));
      } else if (cash > 200) {
        finalAction = 'BUY';
        orderMethod = 'LIMIT';
        targetPrice = currentPrice * (0.99 - Math.random() * 0.005);
        targetQty = 1 + Math.floor(Math.random() * 4);
      }
      break;

    case 'MOMENTUM':
      if (holdingQty > 0 && momentum < -0.06) {
        finalAction = 'SELL';
        orderMethod = 'MARKET';
        targetQty = holdingQty;
      } else if (momentum > 0.06 && cash > 500) {
        finalAction = 'BUY';
        orderMethod = 'MARKET';
        const spend = cash * 0.25;
        targetQty = Math.floor(spend / currentPrice);
      }
      break;

    case 'NEWS':
      if (isNegativeEvent && holdingQty > 0) {
        finalAction = 'SELL';
        orderMethod = 'MARKET';
        targetQty = holdingQty;
      } else if (isPositiveEvent && cash > 1000) {
        finalAction = 'BUY';
        orderMethod = 'MARKET';
        const spend = cash * 0.35;
        targetQty = Math.floor(spend / currentPrice);
      }
      break;

    case 'VALUE':
      if (dailyChange < -5.0 && cash > 1000) {
        finalAction = 'BUY';
        orderMethod = 'LIMIT';
        targetPrice = currentPrice * 0.99;
        const spend = cash * (holdingQty > 0 ? 0.15 : 0.25);
        targetQty = Math.floor(spend / targetPrice);
      } else if (holdingQty > 0 && dailyChange > 8.0) {
        finalAction = 'SELL';
        orderMethod = 'LIMIT';
        targetPrice = currentPrice * 1.01;
        targetQty = holdingQty;
      }
      break;

    case 'WHALE':
      if (Math.random() > 0.85) {
        if (holdingQty > 0) {
          finalAction = 'SELL';
          orderMethod = 'LIMIT';
          targetPrice = currentPrice * 1.04;
          targetQty = Math.floor(holdingQty * 0.5);
        } else if (cash > 20000) {
          finalAction = 'BUY';
          orderMethod = 'MARKET';
          const spend = cash * 0.40;
          targetQty = Math.floor(spend / currentPrice);
        }
      }
      break;
  }

  // Place order via VStock Core OrderEngine
  if (finalAction && targetQty > 0) {
    try {
      await placeOrder(
        bot.id,
        asset.id,
        finalAction,
        orderMethod,
        targetQty,
        orderMethod === 'LIMIT' ? parseFloat(targetPrice.toFixed(2)) : undefined
      );

      // Match order book immediately
      await matchOrderBook(asset.id);
    } catch (e) {
      // Absorb matching exceptions silently
    }
  }
}
