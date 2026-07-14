/**
 * Calculates dynamic current volatility based on trade count frequency, news impact,
 * and base asset volatility.
 */
export function calculateVolatility(
  baseVolatility: number,
  tradesCount: number,
  newsSentiment: number
): number {
  // Incremental volatility modifiers based on frequency of trades in the cycle
  const frequencyModifier = Math.min(0.15, tradesCount * 0.015);
  
  // News impact volatility modifier
  const newsModifier = Math.abs(newsSentiment) * 0.12;

  // Return new volatility bounded between 0.01 (extremely stable) and 1.0 (extremely volatile)
  return parseFloat(Math.max(0.01, Math.min(1.0, baseVolatility + frequencyModifier + newsModifier)).toFixed(4));
}
