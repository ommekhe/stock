import { Trade, Order } from '@prisma/client';

export interface PriceDiscoveryResult {
  newPrice: number;
  newMomentum: number;
  newPressure: number;
  newVolatility: number;
}

export interface EventSignal {
  demandImpact: number;
  supplyImpact: number;
  momentumImpact: number;
  volatilityImpact: number;
  liquidityImpact: number;
}

/**
 * Discovers the new price of an asset based on trading activity, order book state,
 * momentum, volatility, news sentiment, and active event intelligence signals.
 */
export function discoverPrice(
  currentPrice: number,
  baseVolatility: number,
  momentum: number,
  pressure: number,
  outstandingShares: number,
  publicFloat: number,
  recentTrades: Trade[],
  pendingBids: Order[],
  pendingAsks: Order[],
  newsSentiment: number,
  eventSignal: EventSignal,
  mmUserId: string
): PriceDiscoveryResult {

  // 1. Calculate order book pressure (Buy demand vs Sell supply)
  let buyDemand = 0;
  let sellSupply = 0;

  for (const b of pendingBids) {
    if (b.userId !== mmUserId) {
      buyDemand += (b.quantity - b.filledQty);
    }
  }
  for (const a of pendingAsks) {
    if (a.userId !== mmUserId) {
      sellSupply += (a.quantity - a.filledQty);
    }
  }

  // Apply event demand and supply multiplier signals
  if (eventSignal.demandImpact > 0) {
    buyDemand *= (1 + eventSignal.demandImpact);
  }
  if (eventSignal.supplyImpact > 0) {
    sellSupply *= (1 + eventSignal.supplyImpact);
  }

  // Liquidity scale (prevents small order imbalances from spiking prices)
  const baseLiquidity = publicFloat * 0.02;
  const liquidity = baseLiquidity * (1 + eventSignal.liquidityImpact);
  
  let bookPressure = (buyDemand + sellSupply) > 0
    ? (buyDemand - sellSupply) / (buyDemand + sellSupply + liquidity)
    : 0.0;

  // 2. Process matched trades activity
  let executedVolume = 0;
  let averageMatchPrice = 0;

  if (recentTrades.length > 0) {
    let totalValue = 0;
    for (const t of recentTrades) {
      executedVolume += t.quantity;
      totalValue += t.quantity * t.price;
    }
    averageMatchPrice = totalValue / executedVolume;
  }

  // 3. Volatility computation
  // Volatility increases with trade sizes, news sentiment, and active event volatility impact
  const tradeSizeFactor = Math.min(0.2, executedVolume / outstandingShares);
  const newsVolatilityFactor = Math.abs(newsSentiment) * 0.15;
  const newVolatility = Math.max(
    0.01,
    Math.min(1.0, baseVolatility + tradeSizeFactor + newsVolatilityFactor + eventSignal.volatilityImpact)
  );

  // 4. Calculate pressure & momentum
  let tradePressure = 0;
  if (recentTrades.length > 0) {
    tradePressure = (averageMatchPrice - currentPrice) / currentPrice;
  }

  // Combine book pressure (30%) and trade execution pressure (70%)
  const rawPressure = (recentTrades.length > 0)
    ? (bookPressure * 0.3) + (tradePressure * 0.7)
    : bookPressure;

  let newPressure = pressure;
  let newMomentum = momentum;

  if (recentTrades.length > 0) {
    newPressure = pressure * 0.5 + rawPressure * 0.5;
    // Infuse trend continuation/inertia
    newMomentum = momentum * 0.7 + newPressure * 0.3 + eventSignal.momentumImpact * 0.15;
  } else {
    // Decay pressure gradually in absence of matches
    newPressure = pressure * 0.8;
    newMomentum = momentum * 0.8 + eventSignal.momentumImpact * 0.05;
  }

  // 5. Final price calculation
  let newPrice = currentPrice;

  // Real-market Brownian Walk + Momentum drift
  const randomNoise = (Math.random() - 0.5) * currentPrice * newVolatility * 0.04; // Micro noise ticks
  
  if (recentTrades.length > 0) {
    const momentumDrift = currentPrice * newMomentum * newVolatility;
    newPrice = currentPrice + momentumDrift + randomNoise;
  } else {
    // Stable drift + event sentiment drift even during zero trade periods
    const drift = (Math.random() - 0.5) * 0.0015 + (eventSignal.momentumImpact * 0.002);
    const momentumDrift = currentPrice * newMomentum * newVolatility * 0.1;
    newPrice = currentPrice * (1 + drift) + momentumDrift;
  }

  // Mean-reversion stabilizer to prevent runaway markets
  const deviation = (newPrice - currentPrice) / currentPrice;
  if (Math.abs(deviation) > 0.05) {
    // Pull back slightly if price jump exceeds 5% in one cycle
    newPrice -= (newPrice - currentPrice) * 0.2;
  }

  // Lower bound stabilizer
  if (newPrice < 2.0) {
    newPrice = 2.0;
  }

  // Round to 2 decimal places for currency stability
  newPrice = parseFloat(newPrice.toFixed(2));

  return {
    newPrice,
    newMomentum: parseFloat(newMomentum.toFixed(6)),
    newPressure: parseFloat(newPressure.toFixed(6)),
    newVolatility: parseFloat(newVolatility.toFixed(4))
  };
}
