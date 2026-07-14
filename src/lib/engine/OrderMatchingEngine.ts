import { matchOrderBook } from '../orderEngine';

export interface MatchResult {
  assetId: string;
  matchedQty: number;
  matchPrice: number;
  buyerId: string;
  sellerId: string;
}

/**
 * Sweeps the order book for the given asset using the central order matching engine.
 */
export async function matchAssetOrders(assetId: string): Promise<MatchResult[]> {
  await matchOrderBook(assetId);
  return [];
}
