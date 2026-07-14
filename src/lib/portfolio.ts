import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Calculates a user's current net worth and inserts a portfolio snapshot record.
 * Must run inside a Prisma transaction context (tx).
 */
export async function createPortfolioSnapshot(tx: any, userId: string) {
  try {
    const wallet = await tx.userWallet.findUnique({
      where: { userId }
    });
    if (!wallet) return;

    const holdings = await tx.holding.findMany({
      where: { userId },
      include: { asset: true }
    });

    let totalAssetValue = 0;
    for (const h of holdings) {
      totalAssetValue += h.quantity * h.asset.currentPrice;
    }

    const totalNetWorth = wallet.balance + totalAssetValue;

    await tx.portfolioSnapshot.create({
      data: {
        userId,
        totalAssetValue,
        cashBalance: wallet.balance,
        totalNetWorth
      }
    });
  } catch (error) {
    console.error(`Error creating portfolio snapshot for user ${userId}:`, error);
  }
}

/**
 * Creates hourly portfolio snapshots for all active users in the system.
 */
export async function compileHourlyPortfolioSnapshots() {
  try {
    const users = await prisma.user.findMany({
      select: { id: true }
    });

    for (const user of users) {
      await prisma.$transaction(async (tx) => {
        await createPortfolioSnapshot(tx, user.id);
      });
    }
    console.log(`✓ Compiled hourly portfolio snapshots for ${users.length} users.`);
  } catch (error) {
    console.error('Error compiling hourly portfolio snapshots:', error);
  }
}
