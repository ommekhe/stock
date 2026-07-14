import { PrismaClient } from '@prisma/client';
import { getUserAnalytics } from '../lib/analytics';
import { createPortfolioSnapshot } from '../lib/portfolio';

const prisma = new PrismaClient();

async function runTest() {
  console.log('🧪 Starting Personal Trading Analytics Calculation Verification...');

  const testUserEmail = 'analytics_test_user@vstock.com';

  // Cleanup old test data
  await prisma.user.deleteMany({ where: { email: testUserEmail } });

  // Get a target asset
  const asset = await prisma.asset.findFirst();
  if (!asset) {
    throw new Error('❌ Need at least one asset in the database to run the test.');
  }

  // 1. Create a test user
  const user = await prisma.user.create({
    data: {
      email: testUserEmail,
      passwordHash: 'PasswordSecure999!',
      profile: {
        create: {
          username: 'analyticstester',
          avatar: '/avatars/avatar1.png'
        }
      },
      wallet: {
        create: {
          balance: 5000.0
        }
      }
    },
    include: { profile: true, wallet: true }
  });

  console.log(`✓ Created test user with ID: ${user.id}`);

  // 2. Test empty state
  const emptyAnalytics = await getUserAnalytics(user.id);
  if (!emptyAnalytics) {
    throw new Error('❌ Failed to fetch user analytics.');
  }

  if (emptyAnalytics.totalTrades !== 0) {
    throw new Error(`❌ Expected totalTrades to be 0 for a new user, got: ${emptyAnalytics.totalTrades}`);
  }
  console.log('✓ Verified: New user returns clean empty state analytics (totalTrades = 0).');

  // 3. Perform a BUY order and match it to create a trade
  // Create a buy order
  const buyOrder = await prisma.order.create({
    data: {
      userId: user.id,
      assetId: asset.id,
      type: 'BUY',
      method: 'LIMIT',
      price: 100.0,
      quantity: 10,
      status: 'FILLED'
    }
  });

  // Create a corresponding sell order representing the counterparty
  const dummyUser = await prisma.user.findFirst({
    where: { id: { not: user.id } }
  });
  if (!dummyUser) {
    throw new Error('❌ Need another user in the database to act as seller.');
  }

  const sellOrder = await prisma.order.create({
    data: {
      userId: dummyUser.id,
      assetId: asset.id,
      type: 'SELL',
      method: 'LIMIT',
      price: 100.0,
      quantity: 10,
      status: 'FILLED'
    }
  });

  // Create BUY trade
  await prisma.trade.create({
    data: {
      buyOrderId: buyOrder.id,
      sellOrderId: sellOrder.id,
      assetId: asset.id,
      buyerId: user.id,
      sellerId: dummyUser.id,
      price: 100.0,
      quantity: 10
    }
  });

  // Log portfolio snapshots to verify history
  await prisma.holding.create({
    data: {
      userId: user.id,
      assetId: asset.id,
      quantity: 10,
      averagePrice: 100.0
    }
  });

  await prisma.userWallet.update({
    where: { userId: user.id },
    data: { balance: 4000.0 } // 5000 - 1000 cost
  });

  await prisma.$transaction(async (tx) => {
    await createPortfolioSnapshot(tx, user.id);
  });

  console.log('✓ Executed BUY trade and recorded portfolio snapshot.');

  // 4. Perform a SELL trade at a profit to realize P&L
  const sellOrderUser = await prisma.order.create({
    data: {
      userId: user.id,
      assetId: asset.id,
      type: 'SELL',
      method: 'LIMIT',
      price: 150.0,
      quantity: 5,
      status: 'FILLED'
    }
  });

  const buyOrderDummy = await prisma.order.create({
    data: {
      userId: dummyUser.id,
      assetId: asset.id,
      type: 'BUY',
      method: 'LIMIT',
      price: 150.0,
      quantity: 5,
      status: 'FILLED'
    }
  });

  // Create SELL trade (at 150 VC per unit, buying cost was 100 VC)
  await prisma.trade.create({
    data: {
      buyOrderId: buyOrderDummy.id,
      sellOrderId: sellOrderUser.id,
      assetId: asset.id,
      buyerId: dummyUser.id,
      sellerId: user.id,
      price: 150.0,
      quantity: 5
    }
  });

  // Update holdings and wallet
  await prisma.holding.update({
    where: { userId_assetId: { userId: user.id, assetId: asset.id } },
    data: { quantity: 5 } // 10 - 5
  });

  await prisma.userWallet.update({
    where: { userId: user.id },
    data: { balance: 4750.0 } // 4000 + 750 revenue
  });

  await prisma.$transaction(async (tx) => {
    await createPortfolioSnapshot(tx, user.id);
  });

  console.log('✓ Executed SELL trade at profit (+250 VC realized gain) and recorded snapshot.');

  // 5. Query and assert calculations
  const populatedAnalytics = await getUserAnalytics(user.id);
  if (!populatedAnalytics) {
    throw new Error('❌ Failed to fetch user analytics.');
  }

  console.log('🧐 Running assertions on populated analytics data:');
  console.log(`- totalTrades: ${populatedAnalytics.totalTrades} (Expected: 2)`);
  console.log(`- buyOrdersCount: ${populatedAnalytics.buyOrdersCount} (Expected: 1)`);
  console.log(`- sellOrdersCount: ${populatedAnalytics.sellOrdersCount} (Expected: 1)`);
  console.log(`- winRate: ${populatedAnalytics.winRate}% (Expected: 100%)`);
  console.log(`- totalLifetimeReturn: ${populatedAnalytics.totalLifetimeReturn} VC`);
  console.log(`- diversificationScore: ${populatedAnalytics.diversificationScore}`);

  if (populatedAnalytics.totalTrades !== 2) {
    throw new Error('❌ Assert failed: totalTrades should be 2');
  }

  if (populatedAnalytics.winRate !== 100) {
    throw new Error('❌ Assert failed: winRate should be 100%');
  }

  if (populatedAnalytics.bestWorstTrades.highestProfitTrade !== 250) {
    throw new Error(`❌ Assert failed: highestProfitTrade should be 250, got: ${populatedAnalytics.bestWorstTrades.highestProfitTrade}`);
  }

  // 6. Heatmap check
  const activeDays = populatedAnalytics.monthlyPerformance.filter(day => day.status !== 'NO_TRADING');
  if (activeDays.length !== 1) {
    throw new Error(`❌ Assert failed: monthlyPerformance should have 1 active trading day, got: ${activeDays.length}`);
  }
  console.log('✓ Verified: Monthly trading calendar heatmap correctly records active days and realized gains.');

  // Cleanup test user
  await prisma.user.deleteMany({ where: { email: testUserEmail } });
  console.log('🎉 Personal Trading Analytics Verification Passed Cleanly!');
}

runTest().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
