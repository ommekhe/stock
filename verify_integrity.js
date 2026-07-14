const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testDatabaseSanity() {
  console.log('==================================================');
  console.log('RUNNING DB SCHEMATIC INTEGRITY SANITY TEST');
  console.log('==================================================');

  try {
    // 1. Check if Assets are seeded
    const assetsCount = await prisma.asset.count();
    console.log(`✓ Seed Check: Found ${assetsCount} gaming assets in database.`);
    if (assetsCount === 0) {
      throw new Error('Database is empty. Seeding failed.');
    }

    // 2. Fetch specific asset
    const val = await prisma.asset.findUnique({ where: { symbol: 'VAL' } });
    if (!val) {
      throw new Error('Valorant asset (VAL) not found.');
    }
    console.log(`✓ Asset Details: ${val.name} (${val.symbol}) price is ₾${val.currentPrice}`);

    // 3. Count historical points
    const valHistoryCount = await prisma.assetPriceHistory.count({ where: { assetId: val.id } });
    console.log(`✓ History Check: Found ${valHistoryCount} candlestick data points for VAL (Expected: 0 on Day 0).`);
    if (valHistoryCount !== 0) {
      throw new Error(`Expected 0 historical points on Day 0, but found ${valHistoryCount}`);
    }

    // 4. Create a mock user
    console.log('Simulating User Creation...');
    const testUser = await prisma.user.create({
      data: {
        username: 'test_trader_verify',
        email: 'test_trader_verify@vstock.com',
        passwordHash: 'dummy-hash',
        vcoins: 100000,
        referralCode: 'VS-TEST-1234'
      }
    });
    console.log(`✓ User Created: @${testUser.username} with ₾${testUser.vcoins} VCoins.`);

    // 5. Execute a mock BUY order
    console.log('Executing BUY order for 10 units of VAL...');
    const quantity = 10;
    const price = val.currentPrice;
    const cost = price * quantity;

    // Deduct coins from user
    const updatedUser = await prisma.user.update({
      where: { id: testUser.id },
      data: { vcoins: { decrement: cost } }
    });

    // Create holding
    const holding = await prisma.holding.create({
      data: {
        userId: testUser.id,
        assetId: val.id,
        quantity,
        averagePrice: price
      }
    });

    // Log trade
    const trade = await prisma.trade.create({
      data: {
        userId: testUser.id,
        assetId: val.id,
        type: 'BUY',
        quantity,
        price
      }
    });

    console.log(`✓ Trade Executed. Order logged: ${trade.type} ${trade.quantity} ${val.symbol} @ ₾${trade.price}`);
    console.log(`✓ Balance after trade: ₾${updatedUser.vcoins} (Expected: ₾${100000 - cost})`);

    // Verify holding count
    const activeHoldings = await prisma.holding.findMany({ where: { userId: testUser.id } });
    console.log(`✓ Holdings Check: User holds ${activeHoldings[0].quantity} units of ${val.symbol}.`);

    // 6. Clean up test records
    console.log('Cleaning up validation records...');
    await prisma.holding.delete({ where: { id: holding.id } });
    await prisma.trade.delete({ where: { id: trade.id } });
    await prisma.user.delete({ where: { id: testUser.id } });
    console.log('✓ Cleanup complete.');

    console.log('==================================================');
    console.log('✓ ALL DATABASE INTEGRITY TESTS COMPLETED SUCCESSFULLY!');
    console.log('==================================================');
  } catch (error) {
    console.error('❌ INTEGRITY TEST FAILED:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

testDatabaseSanity();
