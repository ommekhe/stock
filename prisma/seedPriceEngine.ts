/**
 * Price Engine Seed Script
 * Run: npx ts-node --compiler-options '{"module":"CommonJS"}' C:\Users\Utkarsh\.gemini\antigravity\brain\d88eb5b4-158b-44ee-949a-b46a4c08744f\scratch\seedPriceEngine.ts
 */

import { PrismaClient, VolatilityProfileName, LiquidityProfileName } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🚀 Seeding Price Engine models...');

  // 1. Seed the 8 Market Engines
  const engines = [
    { name: 'DEMAND', isEnabled: true, weight: 1.0 },
    { name: 'SUPPLY', isEnabled: true, weight: 1.0 },
    { name: 'POPULARITY', isEnabled: true, weight: 1.0 },
    { name: 'EVENT', isEnabled: true, weight: 1.0 },
    { name: 'MARKET_MAKER', isEnabled: true, weight: 1.0 },
    { name: 'MOMENTUM', isEnabled: true, weight: 1.0 },
    { name: 'VOLATILITY', isEnabled: true, weight: 1.0 },
    { name: 'LIQUIDITY', isEnabled: true, weight: 1.0 }
  ];

  for (const eng of engines) {
    const record = await prisma.marketEngine.upsert({
      where: { name: eng.name },
      update: {},
      create: { name: eng.name, isEnabled: eng.isEnabled, weight: eng.weight }
    });
    console.log(`  ✓ Engine: ${record.name} (enabled: ${record.isEnabled})`);
  }

  // 2. Fetch all assets
  const assets = await prisma.asset.findMany();
  console.log(`\n👥 Seeding profiles for ${assets.length} assets...`);

  for (const asset of assets) {
    // Determine Volatility Profile
    let volProfile: VolatilityProfileName = VolatilityProfileName.MEDIUM;
    let volValue = 0.03;
    if (asset.symbol === 'MC') {
      volProfile = VolatilityProfileName.LOW;
      volValue = 0.01;
    } else if (asset.symbol === 'FF') {
      volProfile = VolatilityProfileName.HIGH;
      volValue = 0.08;
    }

    // Determine Liquidity Profile
    let liqProfile: LiquidityProfileName = LiquidityProfileName.MEDIUM;
    let liqMultiplier = 1.0;
    if (asset.symbol === 'MC') {
      liqProfile = LiquidityProfileName.HIGH;
      liqMultiplier = 0.5;
    } else if (asset.symbol === 'FF') {
      liqProfile = LiquidityProfileName.LOW;
      liqMultiplier = 1.5;
    }

    // Upsert AssetPrice
    await prisma.assetPrice.upsert({
      where: { assetId: asset.id },
      update: {},
      create: { assetId: asset.id, price: asset.currentPrice }
    });

    // Upsert VolatilityProfile
    await prisma.volatilityProfile.upsert({
      where: { assetId: asset.id },
      update: { profile: volProfile, indexValue: volValue },
      create: { assetId: asset.id, profile: volProfile, indexValue: volValue }
    });

    // Upsert LiquidityProfile
    await prisma.liquidityProfile.upsert({
      where: { assetId: asset.id },
      update: { profile: liqProfile, multiplier: liqMultiplier },
      create: { assetId: asset.id, profile: liqProfile, multiplier: liqMultiplier }
    });

    console.log(`  ✓ Asset ${asset.symbol}: Price=${asset.currentPrice} | Volatility=${volProfile} (${volValue}) | Liquidity=${liqProfile} (${liqMultiplier})`);
  }

  console.log('\n🎉 Price Engine seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
