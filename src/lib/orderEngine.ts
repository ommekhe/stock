import { PrismaClient, OrderType, OrderMethod, OrderStatus, OHLCInterval } from '@prisma/client';
import { updateMissionProgress, verifyUserLevel } from './marketEngine';
import { createPortfolioSnapshot } from './portfolio';
import { recordUserActivity } from './streak';
import { advanceMissionProgress } from './missions';
import { awardXp, XpAction } from './xpEngine';
import { calculateNewPrice } from './priceEngine';


const prisma = new PrismaClient();

/**
 * Helper to update holdings (handles creation, updating average price, and deletion when quantity is zero)
 */
export async function updateHolding(tx: any, userId: string, assetId: string, qty: number, price: number) {
  const holding = await tx.holding.findFirst({
    where: { userId, assetId }
  });

  if (holding) {
    const newQty = holding.quantity + qty;
    if (newQty <= 0.0001) {
      await tx.holding.delete({
        where: { id: holding.id }
      });
    } else {
      const newAvg = qty > 0 
        ? ((holding.quantity * holding.averagePrice) + (qty * price)) / newQty
        : holding.averagePrice;
      await tx.holding.update({
        where: { id: holding.id },
        data: {
          quantity: newQty,
          averagePrice: parseFloat(newAvg.toFixed(2))
        }
      });
    }
  } else if (qty > 0) {
    await tx.holding.create({
      data: {
        userId,
        assetId,
        quantity: qty,
        averagePrice: price
      }
    });
  }
}

/**
 * Places a new order in the exchange.
 */
export async function placeOrder(
  userId: string,
  assetId: string,
  type: 'BUY' | 'SELL',
  orderMethod: 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT',
  quantity: number,
  price?: number,
  stopPrice?: number
) {
  return await prisma.$transaction(async (tx) => {
    // 1. Verify user and asset
    const user = await tx.user.findUnique({
      where: { id: userId },
      include: { holdings: true }
    });
    const asset = await tx.asset.findUnique({
      where: { id: assetId },
      include: { statistics: true }
    });

    if (!user || !asset || !asset.statistics) {
      throw new Error('User, asset, or asset statistics not found');
    }

    const isMarketMaker = user.email === 'marketmaker@vstock.com';

    // 2. Anti-scalping 5-min sell lock rule (exempt MarketMaker)
    if (type === 'SELL' && !isMarketMaker) {
      const recentBuy = await tx.trade.findFirst({
        where: {
          buyerId: userId,
          assetId,
          timestamp: { gte: new Date(Date.now() - 5 * 60 * 1000) }
        }
      });
      if (recentBuy) {
        throw new Error('Anti-scalping rule: You cannot sell this asset within 5 minutes of a purchase.');
      }
    }

    // 3. Process up-front fund/share locking
    if (type === 'BUY') {
      if (orderMethod === 'LIMIT' || orderMethod === 'STOP_LIMIT') {
        if (!price || price <= 0) throw new Error('Limit price is required');
        const totalCost = price * quantity;
        const fee = totalCost * 0.002;
        const totalRequired = totalCost + fee;

        const wallet = await tx.userWallet.findUnique({
          where: { userId }
        });

        if (!wallet || wallet.balance < totalRequired) {
          throw new Error(`Insufficient VCoins balance. Required: ${totalRequired.toFixed(2)} VC (inc. fee)`);
        }

        // Deduct VCoins from balance and put in lockedBalance
        await tx.userWallet.update({
          where: { userId },
          data: {
            balance: { decrement: totalRequired },
            lockedBalance: { increment: totalRequired }
          }
        });
      } else {
        // MARKET / STOP BUY: check cash against available ask depth or current price if triggering stop
        const currentEstPrice = asset.currentPrice;
        const totalEstCost = currentEstPrice * quantity * 1.5; // Require 50% buffer for slippage
        
        const wallet = await tx.userWallet.findUnique({
          where: { userId }
        });

        if (!wallet || wallet.balance < totalEstCost) {
          // Double check if there are sells in book to estimate actual cost
          const bestSells = await tx.order.findMany({
            where: { assetId, type: 'SELL', status: 'PENDING' },
            orderBy: { price: 'asc' }
          });
          let remainingQty = quantity;
          let calculatedCost = 0;
          for (const s of bestSells) {
            const matchQty = Math.min(remainingQty, s.quantity - s.filledQty);
            calculatedCost += matchQty * (s.price || asset.currentPrice);
            remainingQty -= matchQty;
            if (remainingQty <= 0) break;
          }
          if (remainingQty > 0) {
            calculatedCost += remainingQty * asset.currentPrice * 1.2;
          }
          const actualRequired = calculatedCost * 1.002;
          if (wallet && wallet.balance < actualRequired) {
            throw new Error(`Insufficient VCoins for market order. Estimated cost: ${actualRequired.toFixed(2)} VC`);
          }
        }
      }
    } else {
      // SELL order: lock shares by deducting them from active holding
      if (!isMarketMaker) {
        const holding = user.holdings.find((h) => h.assetId === assetId);
        if (!holding || holding.quantity < quantity) {
          throw new Error(`Insufficient shares to sell. Available: ${holding ? holding.quantity : 0}`);
        }

        // Deduct shares from holding to lock them
        const newQty = holding.quantity - quantity;
        if (newQty <= 0.0001) {
          await tx.holding.delete({ where: { id: holding.id } });
        } else {
          await tx.holding.update({
            where: { id: holding.id },
            data: { quantity: newQty }
          });
        }
      }
    }

    // 4. Create the Order
    const dbType = type === 'BUY' ? OrderType.BUY : OrderType.SELL;
    const dbMethod = OrderMethod[orderMethod];

    const order = await tx.order.create({
      data: {
        userId,
        assetId,
        type: dbType,
        method: dbMethod,
        status: OrderStatus.PENDING,
        quantity,
        price: (orderMethod === 'LIMIT' || orderMethod === 'STOP_LIMIT') ? price : null,
        stopPrice: (orderMethod === 'STOP' || orderMethod === 'STOP_LIMIT') ? stopPrice : null
      }
    });

    // Record trading activity for streak tracking
    await recordUserActivity(userId, 'TRADE');

    return order;
  });
}

/**
 * Cancels a pending order and releases locked resources.
 */
export async function cancelOrder(orderId: string, userId: string) {
  return await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId }
    });

    if (!order) throw new Error('Order not found');
    if (order.userId !== userId) throw new Error('Unauthorized');
    if (order.status !== 'PENDING' && order.status !== 'PARTIALLY_FILLED') {
      throw new Error('Only pending or partially filled orders can be cancelled');
    }

    const remainingQty = order.quantity - order.filledQty;

    // Refund locked resources
    if (order.type === 'BUY') {
      if (order.method === 'LIMIT' || order.method === 'STOP_LIMIT') {
        const refundAmt = remainingQty * (order.price || 0) * 1.002;
        await tx.userWallet.update({
          where: { userId },
          data: {
            balance: { increment: refundAmt },
            lockedBalance: { decrement: refundAmt }
          }
        });
      }
    } else {
      // Refund shares to holding
      const seller = await tx.user.findUnique({ where: { id: userId } });
      const isSellerMM = seller?.email === 'marketmaker@vstock.com';

      if (!isSellerMM) {
        const holding = await tx.holding.findFirst({
          where: { userId, assetId: order.assetId }
        });
        if (holding) {
          await tx.holding.update({
            where: { id: holding.id },
            data: { quantity: { increment: remainingQty } }
          });
        } else {
          await tx.holding.create({
            data: {
              userId,
              assetId: order.assetId,
              quantity: remainingQty,
              averagePrice: order.price || 10.0
            }
          });
        }
      }
    }

    // Update status to CANCELLED
    const updatedOrder = await tx.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.CANCELLED }
    });

    return updatedOrder;
  });
}

/**
 * Matches buy and sell orders on the exchange.
 */
export async function matchOrderBook(assetId: string) {
  let matched = true;

  while (matched) {
    matched = await prisma.$transaction(async (tx) => {
      // 1. Resolve MM user ID
      const mmUser = await tx.user.findFirst({
        where: { email: 'marketmaker@vstock.com' }
      });
      const mmUserId = mmUser ? mmUser.id : null;

      // 2. Fetch pending bids
      const pendingBids = await tx.order.findMany({
        where: {
          assetId,
          type: 'BUY',
          status: { in: [OrderStatus.PENDING, OrderStatus.PARTIALLY_FILLED] },
          method: { in: [OrderMethod.LIMIT, OrderMethod.MARKET] }
        }
      });

      // 3. Fetch pending asks
      const pendingAsks = await tx.order.findMany({
        where: {
          assetId,
          type: 'SELL',
          status: { in: [OrderStatus.PENDING, OrderStatus.PARTIALLY_FILLED] },
          method: { in: [OrderMethod.LIMIT, OrderMethod.MARKET] }
        }
      });

      if (pendingBids.length === 0 || pendingAsks.length === 0) {
        return false; // No matches possible
      }

      // Sort bids (Highest bid first, non-MM priority, oldest first)
      pendingBids.sort((a, b) => {
        const aMarket = a.method === 'MARKET' ? 1 : 0;
        const bMarket = b.method === 'MARKET' ? 1 : 0;
        if (aMarket !== bMarket) return bMarket - aMarket;

        const aPrice = a.price || 0;
        const bPrice = b.price || 0;
        if (aPrice !== bPrice) return bPrice - aPrice;

        const aIsMM = a.userId === mmUserId ? 1 : 0;
        const bIsMM = b.userId === mmUserId ? 1 : 0;
        if (aIsMM !== bIsMM) return aIsMM - bIsMM;

        return a.timestamp.getTime() - b.timestamp.getTime();
      });

      // Sort asks (Lowest ask first, non-MM priority, oldest first)
      pendingAsks.sort((a, b) => {
        const aMarket = a.method === 'MARKET' ? 1 : 0;
        const bMarket = b.method === 'MARKET' ? 1 : 0;
        if (aMarket !== bMarket) return bMarket - aMarket;

        const aPrice = a.price || 999999999;
        const bPrice = b.price || 999999999;
        if (aPrice !== bPrice) return aPrice - bPrice;

        const aIsMM = a.userId === mmUserId ? 1 : 0;
        const bIsMM = b.userId === mmUserId ? 1 : 0;
        if (aIsMM !== bIsMM) return aIsMM - bIsMM;

        return a.timestamp.getTime() - b.timestamp.getTime();
      });

      const bid = pendingBids[0];
      const ask = pendingAsks[0];

      const isBidMarket = bid.method === 'MARKET';
      const isAskMarket = ask.method === 'MARKET';
      
      const bidPrice = bid.price || 0;
      const askPrice = ask.price || 0;

      if (!isBidMarket && !isAskMarket && bidPrice < askPrice) {
        return false; // Limit prices do not cross
      }

      // Determine match price
      let matchPrice = 0;
      if (isBidMarket && isAskMarket) {
        const stats = await tx.assetStatistic.findUnique({ where: { assetId } });
        matchPrice = stats ? stats.openPrice : 10.0;
      } else if (isBidMarket) {
        matchPrice = askPrice;
      } else if (isAskMarket) {
        matchPrice = bidPrice;
      } else {
        matchPrice = bid.timestamp < ask.timestamp ? bidPrice : askPrice;
      }

      const bidRemaining = bid.quantity - bid.filledQty;
      const askRemaining = ask.quantity - ask.filledQty;
      const matchQty = Math.min(bidRemaining, askRemaining);

      const totalCost = matchPrice * matchQty;
      const brokerageFee = totalCost * 0.002;

      // Fetch asset
      const asset = await tx.asset.findUnique({ where: { id: assetId } });
      if (!asset) return false;

      // A. Adjust Buyer Wallet
      if (bid.method === 'LIMIT' || bid.method === 'STOP_LIMIT') {
        const lockedRate = bid.price || matchPrice;
        const preLockedCost = lockedRate * matchQty;
        const preLockedFee = preLockedCost * 0.002;
        const totalPreLocked = preLockedCost + preLockedFee;

        const totalCharged = totalCost + brokerageFee;

        // Deduct from locked balance
        await tx.userWallet.update({
          where: { userId: bid.userId },
          data: { lockedBalance: { decrement: totalPreLocked } }
        });

        // Charge actual cost from locked balance and refund variance if any
        if (totalPreLocked > totalCharged) {
          const refundAmt = totalPreLocked - totalCharged;
          await tx.userWallet.update({
            where: { userId: bid.userId },
            data: { balance: { increment: refundAmt } }
          });
        } else if (totalCharged > totalPreLocked) {
          const excess = totalCharged - totalPreLocked;
          await tx.userWallet.update({
            where: { userId: bid.userId },
            data: { balance: { decrement: excess } }
          });
        }
      } else {
        // MARKET buyer
        const totalCharged = totalCost + brokerageFee;
        await tx.userWallet.update({
          where: { userId: bid.userId },
          data: { balance: { decrement: totalCharged } }
        });
      }

      // B. Adjust Seller Wallet
      const creditedSellerAmt = totalCost - brokerageFee;
      await tx.userWallet.update({
        where: { userId: ask.userId },
        data: { balance: { increment: creditedSellerAmt } }
      });

      // C. Adjust Holdings
      await updateHolding(tx, bid.userId, assetId, matchQty, matchPrice);
      
      const sellerUser = await tx.user.findUnique({ where: { id: ask.userId }, include: { profile: true } });
      const isSellerMM = sellerUser?.email === 'marketmaker@vstock.com';

      const buyerUser = await tx.user.findUnique({ where: { id: bid.userId }, include: { profile: true } });
      const isBuyerMM = buyerUser?.email === 'marketmaker@vstock.com';

      if (isSellerMM) {
        const mmHolding = await tx.holding.findFirst({
          where: { userId: ask.userId, assetId }
        });
        if (mmHolding) {
          const newQty = mmHolding.quantity - matchQty;
          if (newQty <= 0.0001) {
            await tx.holding.delete({ where: { id: mmHolding.id } });
          } else {
            await tx.holding.update({
              where: { id: mmHolding.id },
              data: { quantity: newQty }
            });
          }
        }

        // Decrement MM inventory
        const mmInv = await tx.marketMakerInventory.findUnique({
          where: { assetId }
        });
        if (mmInv) {
          const newTotal = mmInv.totalSharesOwned - matchQty;
          const newAvail = mmInv.availableShares - matchQty;
          await tx.marketMakerInventory.update({
            where: { id: mmInv.id },
            data: {
              totalSharesOwned: Math.max(0, newTotal),
              availableShares: Math.max(0, newAvail)
            }
          });
        }
      }

      if (isBuyerMM) {
        // Increment MM inventory
        const mmInv = await tx.marketMakerInventory.findUnique({
          where: { assetId }
        });
        if (mmInv) {
          const newTotal = mmInv.totalSharesOwned + matchQty;
          const newAvail = mmInv.availableShares + matchQty;
          await tx.marketMakerInventory.update({
            where: { id: mmInv.id },
            data: {
              totalSharesOwned: newTotal,
              availableShares: newAvail
            }
          });
        }
      }

      // D. Update Order Statuses
      const bidNewFilled = bid.filledQty + matchQty;
      const bidStatus = bidNewFilled >= bid.quantity - 0.0001 ? OrderStatus.FILLED : OrderStatus.PARTIALLY_FILLED;
      await tx.order.update({
        where: { id: bid.id },
        data: { filledQty: bidNewFilled, status: bidStatus }
      });

      const askNewFilled = ask.filledQty + matchQty;
      const askStatus = askNewFilled >= ask.quantity - 0.0001 ? OrderStatus.FILLED : OrderStatus.PARTIALLY_FILLED;
      await tx.order.update({
        where: { id: ask.id },
        data: { filledQty: askNewFilled, status: askStatus }
      });

      // E. Create Trade & Brokerage entries
      const trade = await tx.trade.create({
        data: {
          buyOrderId: bid.id,
          sellOrderId: ask.id,
          assetId,
          buyerId: bid.userId,
          sellerId: ask.userId,
          price: matchPrice,
          quantity: matchQty
        }
      });

      // Log trade execution inside Activity Feed
      const buyerUsername = buyerUser?.profile?.username || 'Trader';
      const sellerUsername = sellerUser?.profile?.username || 'Trader';

      if (buyerUser && buyerUser.email !== 'marketmaker@vstock.com') {
        await tx.activityFeed.create({
          data: {
            userId: bid.userId,
            type: 'TRADE_BUY',
            content: `@${buyerUsername} bought ${matchQty} ${asset.symbol} shares at ${matchPrice} VC`
          }
        });
      }

      if (sellerUser && sellerUser.email !== 'marketmaker@vstock.com') {
        await tx.activityFeed.create({
          data: {
            userId: ask.userId,
            type: 'TRADE_SELL',
            content: `@${sellerUsername} sold ${matchQty} ${asset.symbol} shares at ${matchPrice} VC`
          }
        });
      }

      // F. Create Market Maker Trade & Profit records
      if (isSellerMM) {
        await tx.marketMakerTrade.create({
          data: {
            tradeId: trade.id,
            assetId,
            price: matchPrice,
            quantity: matchQty,
            type: OrderType.SELL
          }
        });
        const midPrice = asset.currentPrice;
        const profitAmount = (matchPrice - midPrice) * matchQty;
        if (profitAmount > 0) {
          await tx.marketMakerProfit.create({
            data: {
              assetId,
              amount: parseFloat(profitAmount.toFixed(4)),
              tradeId: trade.id
            }
          });
        }
      }

      if (isBuyerMM) {
        await tx.marketMakerTrade.create({
          data: {
            tradeId: trade.id,
            assetId,
            price: matchPrice,
            quantity: matchQty,
            type: OrderType.BUY
          }
        });
        const midPrice = asset.currentPrice;
        const profitAmount = (midPrice - matchPrice) * matchQty;
        if (profitAmount > 0) {
          await tx.marketMakerProfit.create({
            data: {
              assetId,
              amount: parseFloat(profitAmount.toFixed(4)),
              tradeId: trade.id
            }
          });
        }
      }

      const isMMTrade = isBuyerMM || isSellerMM;

      if (!isMMTrade) {
        await tx.brokerageFee.create({
          data: {
            tradeId: trade.id,
            userId: bid.userId,
            feeAmount: brokerageFee
          }
        });
      }

      // F. Delegate price update, stats, candles, history, and impact calculation to the modular Price Engine
      await calculateNewPrice(assetId, matchQty, matchPrice, tx);

      await updateMissionProgress(bid.userId, 'BUY_STOCKS', 1);

      // Advance daily/weekly/season/achievement progress using our new unified missions system
      await advanceMissionProgress(bid.userId, 'BUY', 1);
      await advanceMissionProgress(ask.userId, 'SELL', 1);

      // Award XP via centralized engine (non-blocking, outside hot path)
      // Use setImmediate to avoid blocking the order match response
      setImmediate(async () => {
        try {
          // Buyer XP
          await awardXp({
            userId: bid.userId,
            action: XpAction.TRADE_BUY,
            referenceId: bid.id,
            reason: `Bought ${matchQty} shares at ${matchPrice}`,
          });

          // Seller XP (base sell award)
          await awardXp({
            userId: ask.userId,
            action: XpAction.TRADE_SELL,
            referenceId: ask.id,
            reason: `Sold ${matchQty} shares at ${matchPrice}`,
          });

          // Check realized profit for the seller — award bonus XP
          const sellerHolding = await prisma.holding.findFirst({
            where: { userId: ask.userId, assetId }
          });
          if (sellerHolding) {
            const profit = (matchPrice - sellerHolding.averagePrice) * matchQty;
            if (profit > 0) {
              await advanceMissionProgress(ask.userId, 'PROFIT', Math.round(profit));
              await awardXp({
                userId: ask.userId,
                action: XpAction.TRADE_PROFITABLE,
                referenceId: ask.id,
                reason: `Profitable sell: +${profit.toFixed(2)} gain`,
              });
            }
          }
        } catch (xpErr) {
          console.error('[XpEngine] Trade XP award error:', xpErr);
        }
      });

      await createPortfolioSnapshot(tx, bid.userId);
      await createPortfolioSnapshot(tx, ask.userId);

      return true;
    });
  }

  // Trigger stop orders
  const updatedStats = await prisma.assetStatistic.findFirst({
    where: { assetId }
  });
  if (updatedStats) {
    await processStopOrders(assetId, updatedStats.highPrice);
  }
}

/**
 * Triggers pending Stop/Stop-Limit orders when price bounds hit.
 */
export async function processStopOrders(assetId: string, currentPrice: number) {
  const triggeredOrders = await prisma.order.findMany({
    where: {
      assetId,
      status: OrderStatus.PENDING,
      method: { in: [OrderMethod.STOP, OrderMethod.STOP_LIMIT] },
      OR: [
        { type: OrderType.BUY, stopPrice: { lte: currentPrice } },
        { type: OrderType.SELL, stopPrice: { gte: currentPrice } }
      ]
    }
  });

  for (const order of triggeredOrders) {
    const nextMethod = order.method === OrderMethod.STOP ? OrderMethod.MARKET : OrderMethod.LIMIT;
    
    await prisma.order.update({
      where: { id: order.id },
      data: {
        method: nextMethod,
        timestamp: new Date()
      }
    });

    await matchOrderBook(assetId);
  }
}
