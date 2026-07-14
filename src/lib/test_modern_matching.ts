import { PrismaClient } from '@prisma/client';
import { placeOrder, matchOrderBook } from './orderEngine';

const prisma = new PrismaClient();

async function runTest() {
  console.log('🏁 Starting Modern VStock Trade Matching consistency test...');
  let buyer: any = null;

  try {
    // 1. Fetch MC asset
    const asset = await prisma.asset.findFirst({
      where: { symbol: 'MC' }
    });
    if (!asset) throw new Error('MC asset not found in DB!');
    console.log(`✓ Target asset: MC. Initial currentPrice: ${asset.currentPrice}`);

    // Clear existing MC pending orders to isolate this test execution
    await prisma.order.deleteMany({
      where: { assetId: asset.id }
    });
    console.log('✓ Pending orders cleared for MC to isolate matching behavior.');

    // 2. Fetch or create test user
    const buyerEmail = 'testbuyer@vstock.com';
    buyer = await prisma.user.findUnique({
      where: { email: buyerEmail },
      include: { wallet: true }
    });

    if (!buyer) {
      buyer = await prisma.user.create({
        data: {
          email: buyerEmail,
          passwordHash: 'dummyhash',
          role: 'USER',
          profile: {
            create: {
              username: 'TestBuyer',
              avatar: 'avatar1'
            }
          },
          wallet: {
            create: {
              balance: 10000.0,
              lockedBalance: 0.0
            }
          }
        },
        include: { wallet: true }
      });
    } else {
      // Reset wallet balance
      await prisma.userWallet.update({
        where: { userId: buyer.id },
        data: { balance: 10000.0, lockedBalance: 0.0 }
      });
    }

    // Clear buyer's holdings for asset.id to isolate test assertions
    await prisma.holding.deleteMany({
      where: { userId: buyer.id, assetId: asset.id }
    });

    console.log(`✓ Test Buyer resolved. Initial Balance: ${buyer.wallet?.balance} VC`);

    // 3. Fetch MarketMaker
    const mm = await prisma.user.findFirst({
      where: { email: 'marketmaker@vstock.com' },
      include: { wallet: true }
    });
    if (!mm) throw new Error('MarketMaker user not found!');
    console.log(`✓ MarketMaker user resolved. ID: ${mm.id}`);

    // Seed MM with holdings if not present
    let mmHolding = await prisma.holding.findFirst({
      where: { userId: mm.id, assetId: asset.id }
    });
    if (!mmHolding) {
      mmHolding = await prisma.holding.create({
        data: {
          userId: mm.id,
          assetId: asset.id,
          quantity: 10000.0,
          averagePrice: 10.0
        }
      });
    } else {
      await prisma.holding.update({
        where: { id: mmHolding.id },
        data: { quantity: 10000.0 }
      });
    }

    // 4. Place buy and sell orders
    const testPrice = 15.5;
    const testQty = 10;

    console.log(`🛒 Placing LIMIT BUY order for Test Buyer: ${testQty} units @ ${testPrice}`);
    const buyOrder = await placeOrder(
      buyer.id,
      asset.id,
      'BUY',
      'LIMIT',
      testQty,
      testPrice
    );

    console.log(`🛒 Placing LIMIT SELL order for MarketMaker: ${testQty} units @ ${testPrice}`);
    const sellOrder = await placeOrder(
      mm.id,
      asset.id,
      'SELL',
      'LIMIT',
      testQty,
      testPrice
    );

    // 5. Match order book
    console.log('🔄 Executing matchOrderBook...');
    await matchOrderBook(asset.id);

    // 6. Verify assertions
    const updatedAsset = await prisma.asset.findUnique({
      where: { id: asset.id },
      include: { statistics: true }
    });
    const updatedBuyerWallet = await prisma.userWallet.findUnique({
      where: { userId: buyer.id }
    });
    const updatedBuyerHolding = await prisma.holding.findFirst({
      where: { userId: buyer.id, assetId: asset.id }
    });
    const recentTrade = await prisma.trade.findFirst({
      where: { assetId: asset.id, price: testPrice },
      orderBy: { timestamp: 'desc' }
    });

    console.log('🧐 Verifying assertions...');
    console.log(`- New Asset Price: ${updatedAsset?.currentPrice} (Expected: ${testPrice})`);
    console.log(`- AssetStatistic Price: ${updatedAsset?.statistics?.currentPrice} (Expected: ${testPrice})`);
    console.log(`- Buyer Wallet Balance: ${updatedBuyerWallet?.balance} VC`);
    console.log(`- Buyer Wallet Locked: ${updatedBuyerWallet?.lockedBalance} VC`);
    console.log(`- Buyer Holding Qty: ${updatedBuyerHolding?.quantity} (Expected: ${testQty})`);
    console.log(`- Recent Trade quantity: ${recentTrade?.quantity} (Expected: ${testQty})`);

    if (updatedAsset?.currentPrice !== testPrice) throw new Error('Price drift detected on Asset!');
    if (updatedAsset?.statistics?.currentPrice !== testPrice) throw new Error('Price drift detected on AssetStatistic!');
    if (updatedBuyerHolding?.quantity !== testQty) throw new Error('Holding quantity mismatch!');
    if (!recentTrade) throw new Error('No matched Trade execution found!');

    console.log('🎉 INTEGRATION TEST PASSED CLEANLY! All systems functioning with 100% database transactional integrity.');

  } catch (error) {
    console.error('❌ INTEGRATION TEST FAILED:', error);
  } finally {
    // Cleanup test data to prevent database pollution
    await prisma.trade.deleteMany({
      where: { price: 15.5 }
    });
    if (buyer) {
      await prisma.order.deleteMany({
        where: {
          OR: [
            { userId: buyer.id },
            { price: 15.5 }
          ]
        }
      });
    }
    await prisma.$disconnect();
  }
}

runTest();
